#!/usr/bin/env bash
# Stage all changes, create a dated commit when needed and push the current branch.
# Usage: ./update_push_git.sh [--check | --help]
# Use --check for a local preview. Review .gitignore and tracked settings first.
# Run interactively if sensitive filenames appear. Use a token at Git's password prompt.
# GitHub: verify the current account and set local name and noreply email.
# Requires Python 3 and Git credential-cache for HTTPS. --check stays offline.
set -euo pipefail
export LC_ALL=C

fail() { printf 'Error: %s\n' "$*" >&2; exit 1; }
# Retain the original exit status, including failures from hooks and Git LFS.
trap 'rc=$?; printf "Error: %s failed (exit %s). See the output above.\n" "$step" "$rc" >&2; exit "$rc"' ERR
step="Repository check"
check=false
case ${1:-} in
    --check|--dry-run) check=true; export GIT_OPTIONAL_LOCKS=0 GIT_NO_LAZY_FETCH=1 ;;
    --help|-h) sed -n '2,7s/^# //p' "${BASH_SOURCE[0]}"; exit 0 ;;
    "") ;;
    *) fail "Unknown option. Run $0 --help for usage." ;;
esac
(( $# <= 1 )) || fail "Run $0 --help for usage."

# Use the checkout containing this script, even from a different working directory.
unset CDPATH
cd -P -- "$(dirname -- "${BASH_SOURCE[0]}")"
root=$(git rev-parse --show-toplevel) || fail "Place this script in a Git working tree."
cd -- "$root"
ref=$(git symbolic-ref --quiet HEAD) || fail "Detached HEAD. Switch to a branch first."
[[ $ref == refs/heads/* ]] || fail "HEAD does not point to a local branch."
branch=${ref#refs/heads/}
printf 'Repository: %s\nBranch: %s\n' "$root" "$branch"
for state in MERGE_HEAD CHERRY_PICK_HEAD REVERT_HEAD rebase-merge rebase-apply sequencer; do
    marker=$(git rev-parse --git-path "$state")
    [[ ! -e $marker ]] || fail "Finish the current Git operation first ($state)."
done

# Read the configuration directly. A new branch may not have a tracking ref yet.
setting() { git config --get "$1" || [[ $? == 1 ]]; }
upstream=$(setting "branch.$branch.remote")
merge=$(git config --get-all "branch.$branch.merge" || [[ $? == 1 ]])
# Honor a push-only remote, for example when publishing to a fork.
remote=$(setting "branch.$branch.pushRemote")
if [[ -z $remote ]]; then remote=$(setting remote.pushDefault); fi
remote=${remote:-$upstream}
remotes=$(git remote)
[[ -n $remotes ]] || fail "No Git remote. Configure a remote first."
has_remote() { grep -Fxq -- "$1" <<< "$remotes"; }
if [[ -z $remote ]]; then
    if has_remote origin; then
        remote=origin
    elif [[ $remotes != *$'\n'* ]]; then
        remote=$remotes
    else
        fail "Multiple remotes and no origin. Configure a remote for this branch."
    fi
fi
if [[ $remote == -* || $remote == . ]] || ! has_remote "$remote"; then
    fail "The selected remote is not configured. Check git remote and your branch settings."
fi
target=$ref
if [[ $remote == "$upstream" && -n $merge ]]; then
    target=$merge
fi
if [[ $target != refs/heads/* ]] || ! git check-ref-format "$target"; then
    fail "Expected a single, valid remote branch."
fi
printf 'Remote: %s\nRemote branch: %s\n' "$remote" "${target#refs/heads/}"
has_head=false
if git rev-parse --verify --quiet HEAD >/dev/null; then has_head=true; fi

# Review names only. Ignored files already tracked by Git can still be committed.
step="Local status check"
pending=$(git status --porcelain=v1 --no-renames --untracked-files=all)
if [[ -n $pending ]]; then
    printf 'Changes to include (new, modified and deleted files):\n%s\n' "$pending"
else
    printf '%s\n' "No working tree changes."
fi
if ! $has_head; then
    printf '%s\n' "First commit on this branch. Push only if the remote branch is new."
fi
# This is a filename warning, not a scan of file contents.
sensitive='^.. "?(.*/)?(\.env(\..*)?|.*\.(pem|key|p12|pfx)|id_(rsa|ed25519)|credentials\.json)"?$'
if grep -Eiq "$sensitive" <<< "$pending"; then
    printf '%s\n' "Warning: possible secrets in the listed files. Check their contents before publishing." >&2
    if ! $check; then
        [[ -t 0 ]] || fail "Review potentially sensitive files in an interactive terminal."
        read -r -p "Have you checked the files and want to include them? [y/N] " answer || fail "Cancelled."
        [[ $answer == [Yy] || $answer == [Yy][Ee][Ss] ]] || fail "Cancelled before staging."
    fi
fi
if $check; then
    printf '%s\n' "Local preview only. Nothing staged or committed. No remote contacted."
    exit 0
fi

# Keep this script portable. GitHub authenticates the transport separately from
# the author of a local commit. Resolve the actual account before changing Git.
step="GitHub identity"
auth_options=()
auth_dir=
close_auth() {
    if [[ -n $auth_dir ]]; then
        git credential-cache --socket="$auth_dir/socket" exit </dev/null >/dev/null 2>&1 || :
        rmdir -- "$auth_dir" 2>/dev/null || :
    fi
}
configure_identity() {
    local url account login uid email
    local get_url=(git remote get-url)
    if [[ $1 == push ]]; then get_url+=(--push); fi
    # Never print a remote URL. It might contain a credential.
    set +x
    url=$("${get_url[@]}" --all "$remote") || fail "Cannot read the remote URL."
    [[ $url != *$'\n'* ]] || fail "Use a single destination to identify one GitHub account."
    case $url in
        https://github.com/*|https://*@github.com/*)
            auth_dir=$(mktemp -d /tmp/git-auth.XXXXXXXXXX) || fail "Cannot create a private Git socket directory."
            trap close_auth EXIT
            ;;
        git@github.com:*|ssh://git@github.com/*|ssh://git@github.com:*|ssh://git@ssh.github.com:443/*) ;;
        *github.com*) fail "Use a standard GitHub HTTPS or SSH remote without embedded secrets." ;;
        *) printf '%s\n' "Not a standard github.com remote. Keeping the existing Git identity."; return ;;
    esac
    command -v python3 >/dev/null || fail "Python 3 is required to verify the GitHub identity."
    printf '%s\n' "Checking the authenticated GitHub account for $remote..."
    # For HTTPS, Git prompts on the terminal or uses its configured helper. The
    # token stays out of command arguments, environment variables and Git config.
    account=$(python3 -I - "$auth_dir" 3<<<"$url" <<'PY'
import http.client
import json
import os
import re
import subprocess
import sys

cache = sys.argv[1]
url = os.fdopen(3).read().rstrip("\n")
headers = {"Accept": "application/vnd.github+json", "User-Agent": "git-update-script"}
endpoint = "/user"
try:
    if cache:
        if not re.fullmatch(r"https://(?:[A-Za-z0-9-]{1,39}@)?github\.com/[\w.-]+/[\w.-]+/?", url, re.ASCII):
            sys.exit("Use a GitHub HTTPS remote without a password, query or fragment.")
        auth = subprocess.check_output(["git", "credential", "fill"],
                                       input=("url=" + url + "\n\n").encode())
        fields = dict(line.split(b"=", 1) for line in auth.splitlines() if b"=" in line)
        if fields.get(b"host") != b"github.com" or fields.get(b"protocol") != b"https" or not fields.get(b"password"):
            sys.exit("Git did not provide a GitHub HTTPS credential.")
        headers["Authorization"] = "Bearer " + fields[b"password"].decode("ascii")
    else:
        # GitHub's successful SSH greeting normally returns status 1 (no shell).
        if os.getenv("GIT_SSH_COMMAND") or os.getenv("GIT_SSH") or subprocess.call(
            ["git", "config", "--get", "core.sshCommand"], stdout=subprocess.DEVNULL) != 1:
            sys.exit("Cannot verify a custom SSH command. Use a standard GitHub remote.")
        ssh = ["ssh", "-T", "-o", "ConnectTimeout=15"]
        host = "github.com"
        if url.startswith("ssh://"):
            dest = re.match(r"ssh://git@(github\.com|ssh\.github\.com)(?::([0-9]+))?/", url)
            if not dest:
                sys.exit("Invalid SSH URL.")
            host, port = dest.groups()
            if port:
                ssh += ["-p", port]
        result = subprocess.run(ssh + ["git@" + host], stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        greeting = re.search(rb"^Hi ([A-Za-z0-9_-]+)! You've successfully authenticated", result.stdout, re.M)
        if not greeting or result.returncode not in (0, 1):
            sys.exit("Could not verify an SSH user. Check the key and known hosts. Deploy keys are unsupported.")
        endpoint = "/users/" + greeting[1].decode("ascii")

    api = http.client.HTTPSConnection("api.github.com", timeout=15)
    api.request("GET", endpoint, headers=headers)
    response = api.getresponse()
    if response.status != 200:
        sys.exit("GitHub identity check failed (HTTP %d). Check authentication and API limits." % response.status)
    profile = json.load(response)
    api.close()
    login, uid = profile["login"], profile["id"]
    if not re.fullmatch(r"[A-Za-z0-9_-]+", login) or type(uid) is not int or uid <= 0:
        sys.exit("GitHub returned an invalid account.")
    if cache:
        # Pass the same verified credential to Git (including Git LFS) in memory.
        subprocess.run(["git", "credential-cache", "--timeout=900", "--socket=" + cache + "/socket",
                        "store"], input=auth + b"\n", check=True, stdout=subprocess.DEVNULL)
    elif login.lower() != endpoint.split("/")[-1].lower():
        sys.exit("GitHub account did not match the SSH greeting.")
    print(login, uid)
except (OSError, ValueError, TypeError, KeyError, subprocess.SubprocessError, http.client.HTTPException):
    sys.exit("Cannot verify GitHub identity. Check the network, Git credentials and credential-cache.")
PY
    ) || fail "Authentication failed. No Git identity changed."
    read -r login uid <<<"$account"
    [[ $login =~ ^[A-Za-z0-9_-]+$ && $uid =~ ^[1-9][0-9]*$ ]] || fail "Invalid account."
    email="$uid+$login@users.noreply.github.com"
    if [[ -n $auth_dir ]]; then
        # Do not silently prompt for a different account during the transfer.
        auth_options=(-c credential.helper= -c "credential.helper=cache --socket=$auth_dir/socket"
                      -c credential.interactive=false -c http.extraHeader=)
        export GIT_TERMINAL_PROMPT=0 GIT_ASKPASS=/bin/false
    fi
    git config --local user.name "$login"
    git config --local user.email "$email"
    # Override inherited author and committer environment variables for this run.
    export GIT_AUTHOR_NAME="$login" GIT_AUTHOR_EMAIL="$email"
    export GIT_COMMITTER_NAME="$login" GIT_COMMITTER_EMAIL="$email"
    printf 'Local Git identity: %s <%s>\n' "$login" "$email"
}
configure_identity push

step="Staging"
printf '%s\n' "Staging all changes..."
git add -A -- .
# Exit code 1 means differences. Any other nonzero status is a real error.
step="Staged changes check"
if git diff --cached --quiet --; then
    $has_head || fail "No files to commit yet. Check your .gitignore."
    printf '%s\n' "Nothing new to commit. Checking for commits to push."
else
    rc=$?
    if (( rc != 1 )); then
        printf 'Error: Cannot inspect staged changes (exit %s).\n' "$rc" >&2
        exit "$rc"
    fi
    step="Commit"
    message="chore: update repository on $(date +%F)"
    printf 'Creating commit: %s\n' "$message"
    git commit -m "$message"
fi

# Set tracking on first push, but preserve a separate pull remote when using a fork.
step="Push"
options=(--progress)
if [[ -z $upstream || ( $remote == "$upstream" && ( -z $merge || $has_head == false ) ) ]]; then
    options+=(--set-upstream)
fi
printf 'Pushing to %s/%s.\n' "$remote" "${target#refs/heads/}"
git "${auth_options[@]}" push "${options[@]}" "$remote" "HEAD:$target"
printf '%s\n' "Push completed."
