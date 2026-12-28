<script>
    // Both the legacy service windows and the Svelte 5 stations use this component.
    import { biographyLabel, showBiography } from "./service-profile.js";
    import { reportError } from "../../logger.ts";

    export let profile;
    export let managementDescription = "";
    let failedImage = "";
    function read() {
        const visible = profile.img === failedImage ? { ...profile, img: undefined } : profile;
        showBiography(visible, managementDescription).catch((error) => reportError(biographyLabel(), error));
    }
</script>

<div class="service-profile">
    {#if profile.img && profile.img !== failedImage}
        <img src={profile.img} alt="" on:error={() => (failedImage = profile.img)} />
    {/if}
    <div class="caption">
        <strong>{profile.name}</strong>
        {#if profile.description}<small class="excerpt">{profile.description.split("\n", 1)[0]}</small>{/if}
        {#if profile.note}<small class="instructions">{profile.note}</small>{/if}
    </div>
    {#if profile.description || managementDescription}
        <button
            type="button"
            class="read"
            title={biographyLabel()}
            aria-label={biographyLabel()}
            aria-haspopup="dialog"
            on:click={read}
        >
            <i class="fa-solid fa-book-open"></i>
        </button>
    {/if}
</div>

<style>
    .service-profile {
        display: flex;
        align-items: center;
        flex: 1 1 12rem;
        min-width: 0;
        gap: 0.6rem;
        text-align: start;
    }
    img {
        flex: none;
        width: 42px;
        height: 42px;
        border: 0;
        border-radius: 5px;
        object-fit: cover;
    }
    .caption {
        flex: 1;
        min-width: 0;
        overflow-wrap: anywhere;
    }
    strong,
    small {
        display: block;
        line-height: 1.3;
    }
    strong {
        font-size: 1.1rem;
    }
    .excerpt,
    .caption:has(.excerpt) strong {
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .excerpt {
        font-style: italic;
        font-size: 0.91rem;
    }
    .instructions {
        max-height: 4rem;
        overflow: auto;
        margin-top: 0.18rem;
    }
    button.read {
        flex: none;
        width: 2rem;
        height: 2rem;
        padding: 0;
        color: inherit;
        border-radius: 5px;
    }
    .read i {
        margin: 0;
    }
</style>
