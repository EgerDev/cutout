import type { ReactNode } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { DocPage, DocSection } from "@/features/site/doc-page";
import { docHead } from "@/features/site/doc-head";
import { SITE_CONTACT, SITE_OPERATOR } from "@/lib/brand";

export const Route = createFileRoute("/privacy")({
  head: () =>
    docHead(
      "Privacy",
      "What Cutout does with your images, what this site's server and the model host can see when you use it, and what is stored in your browser.",
    ),
  component: Privacy,
});

const REPO = "https://github.com/EgerDev/cutout";

function A({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href}>{children}</a>;
}

function Privacy() {
  return (
    <DocPage
      title="Privacy"
      subtitle="What happens to your images, which servers see what when you use Cutout, and what stays in your browser. Effective 18 December 2026."
    >
      <DocSection title="Your images">
        <p>
          Cutout opens, processes and edits your images inside your browser. They are not uploaded
          to this site&apos;s server or to anyone else. The background-removal and other models run
          on your device, using WebGPU or WebAssembly.
        </p>
        <p>
          Cutout has no accounts, cookies, analytics, advertising or tracking scripts. When you
          close or reload the tab, only items you chose to save or download remain. A downloaded
          .cutout project can contain original images and their metadata, results, backgrounds,
          logos and edits. Treat it like the original photos.
        </p>
      </DocSection>

      <DocSection title="What this site's server records">
        <p>
          Your browser requests the app from this site. A launch link can include a source image
          address or file name in its query string, which this site's host receives even before you
          choose whether to open the image.
        </p>
        <p>
          Cutout's default server configuration leaves request access logs off. A hosting provider,
          proxy or CDN may record requests, and operational errors can appear in server logs.
          Contact the site operator for its logging and retention practices.
        </p>
      </DocSection>

      <DocSection title="Other services your browser contacts">
        <p>
          <strong>Model downloads.</strong> When you first use a model or download it ahead of time,
          your browser requests its files from{" "}
          {import.meta.env.VITE_MODEL_HOST ? (
            <strong>{new URL(import.meta.env.VITE_MODEL_HOST).host}</strong>
          ) : (
            <A href="https://huggingface.co/privacy">
              Hugging Face and its content delivery network
            </A>
          )}
          . The host receives connection information such as your IP address and browser type. Your
          photo stays on this device. Your browser normally reuses the cached model files.
        </p>
        <p>
          <strong>Image links.</strong> A link to Cutout can name an image on another website with{" "}
          <code>?src=</code>. Cutout shows you that website&apos;s name and asks before loading
          anything from it. If you agree, your browser fetches the image directly from that website,
          which then receives your IP address, your browser&apos;s user agent and the address of
          this site. Cutout stops at redirects and sends no cookies with the image request.
        </p>
        <p>
          <strong>Google Maps.</strong> If a photo contains GPS coordinates, the Info panel shows
          them with a map link. Only if you click that link does your browser open Google Maps with
          those coordinates in the address, which Google then receives along with your IP address.
        </p>
        <p>
          <strong>Sharing.</strong> If you use Share, the file goes to the app or contact you pick
          in your device&apos;s share sheet.
        </p>
      </DocSection>

      <DocSection title="What is stored in your browser">
        <p>Nothing below is sent anywhere. It stays in this browser on this device.</p>
        <ul>
          <li>
            <strong>Saved workspace</strong>, only if you choose to save it (the{" "}
            <em>Save workspace</em> button in the header). Once you turn on{" "}
            <em>Enable local autosave</em> in that dialog, the saved copy is updated shortly after
            every change. Autosave pauses when you reset the workspace or another tab replaces the
            saved copy. You can also pause it, delete the saved copy or close the tab. The saved
            copy holds your original files exactly as you opened them, including any metadata inside
            them such as GPS location, camera details and dates, plus file names, results,
            background images and settings, up to 250 MB. It is stored in an IndexedDB database
            named <code>cutout-workspace</code>, which is not created until you save. A{" "}
            <code>cutout.saved</code> marker in local storage identifies the current revision so two
            tabs can detect a conflicting save.
          </li>
          <li>
            <strong>Saved styles</strong> in <code>cutout.styles.v1</code> in local storage. These
            hold names, colour settings, backgrounds and framing without images or brush strokes.
          </li>
          <li>
            <strong>Offline app</strong>. Choosing Save app offline installs a service worker and
            caches verified app files under a versioned <code>cutout-app-</code> name. This cache
            excludes personal images, project files and URLs with query parameters.
          </li>
          <li>
            <strong>Downloaded models</strong>, in the browser&apos;s cache (
            <code>transformers-cache</code>), so they are not downloaded again.
          </li>
          <li>
            <strong>Enhance timings</strong> (<code>cutout.enhance.tileMs</code> in local storage):
            how long enhancing took on this device. Only earlier versions, which offered Enhance,
            wrote it; this version removes it when you clear local workspace data.
          </li>
          <li>
            <strong>Earlier WebGPU settings.</strong> Cutout remembers a new graphics failure for
            the current page. It can also read a fallback decision saved by an earlier version under{" "}
            <code>cutout:removal-webgpu-failure:v1</code>. Clearing local workspace data removes
            that decision and older <code>bg0:webgpu-failure:…</code> entries, which could include
            your browser&apos;s user agent.
          </li>
          <li>
            <strong>Your theme</strong> (<code>cutout:theme</code> in local storage), only if you
            switch to Paper, the light theme. Switching back to Graphite removes it. Clearing local
            workspace data leaves it, since it is a preference rather than workspace data.
          </li>
        </ul>
      </DocSection>

      <DocSection title="Deleting it">
        <p>
          Open <em>Saved workspace</em> in the header and choose <em>Delete saved workspace</em> (or{" "}
          <em>Clear local workspace data</em> when nothing is saved). This deletes the whole{" "}
          <code>cutout-workspace</code> database, saved styles and the <code>cutout.saved</code>,
          enhance-timing and WebGPU entries in local storage. A random deletion receipt remains so
          other open tabs cannot restore a deleted copy through a delayed autosave. It contains no
          images or settings.
        </p>
        <p>
          Downloaded files remain on disk. Remove the offline app and models separately under{" "}
          <em>On-device models</em>, or remove everything this site stored by clearing its data in
          your browser&apos;s settings.
        </p>
      </DocSection>

      <DocSection title="Metadata in your photos">
        <p>
          Photos often carry hidden details such as where and when they were taken and which device
          took them. The images Cutout exports are newly encoded and do not copy the original&apos;s
          metadata.
        </p>
        <p>
          With <em>Strip metadata</em> on, <em>Download original, cleaned</em> gives you the
          original photo without its metadata. PNG, JPEG and WebP files keep their original pixels;
          other formats are converted to PNG (very large ones are scaled down to what this device
          can re-encode, and Cutout tells you when that happens). If Cutout cannot remove the
          metadata from a file, it tells you and saves nothing.
        </p>
      </DocSection>

      <DocSection title="Who runs this site and how to reach us">
        <p>
          This site is run by {SITE_OPERATOR || "the person or organisation hosting it"}.
          Cutout&apos;s source code is public at <A href={REPO}>github.com/EgerDev/cutout</A>, so
          you can check what it does.
        </p>
        {SITE_CONTACT ? (
          <p>
            For questions about privacy, including questions about access-log entries that concern
            you, write to <A href={`mailto:${SITE_CONTACT}`}>{SITE_CONTACT}</A>.
          </p>
        ) : null}
        <p>
          For questions about the Cutout software, open an issue at{" "}
          <A href={`${REPO}/issues`}>github.com/EgerDev/cutout/issues</A>. Issues are public:
          describe your question without posting personal details there. To report a security
          problem in the software privately, use{" "}
          <A href={`${REPO}/security/advisories/new`}>GitHub private vulnerability reporting</A>.
        </p>
        <p>
          If this page changes, the date at the top changes too, and every earlier version is in the
          repository&apos;s history.
        </p>
      </DocSection>
    </DocPage>
  );
}
