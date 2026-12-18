import type { ReactNode } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { DocPage, DocSection } from "@/features/site/doc-page";
import { docHead } from "@/features/site/doc-head";

export const Route = createFileRoute("/guide")({
  head: () =>
    docHead(
      "Guide",
      "How to open images in Cutout, remove and refine backgrounds, frame and export the result, work on several images, save a workspace, and which browsers are supported.",
    ),
  component: Guide,
});

function Guide() {
  return (
    <DocPage
      title="Guide"
      subtitle="Open a photo, remove its background, refine the edge, then frame and export it. Everything happens in this browser, on this device."
    >
      <DocSection title="Open images">
        <p>
          Choose files, drop them anywhere on the page, or paste with <Keys k="⌘ V" /> or{" "}
          <Keys k="Ctrl V" />. Up to 15 images open at once. On a phone, <strong>Take photo</strong>{" "}
          opens the camera.
        </p>
        <p>
          Cutout opens PNG, JPEG, WebP, AVIF, GIF, BMP, HEIC and HEIF, TIFF up to 50 MiB (52,428,800
          bytes) and SVG. It draws DXF files and opens embedded images or previews from PDF, DWG and
          SketchUp files. The <a href="/library">Library</a> explains how each format is read.
        </p>
      </DocSection>

      <DocSection title="Remove the background">
        <p>
          Removal starts as soon as an image opens. Photos go through an on-device neural network;
          the first one downloads the model (about 90–192 MB, depending on the device) into your
          browser’s cache. Flat art on a plain backdrop, such as logos, scans and clip art, uses a
          faster colour key with crisp anti-aliased edges. <strong>Info</strong> shows which method
          ran. <strong>Stop</strong>, on the progress bar, ends a removal; <strong>Retry</strong>{" "}
          starts it again.
        </p>
        <p>
          In <strong>Adjust → Removal</strong>, <strong>Quick</strong> uses one model pass or a fast
          key. <strong>Auto</strong> also refines small subjects. <strong>Maximum detail</strong>{" "}
          tries the model first on opaque images and can use more crops. If the model cannot find a
          subject, a background key can still recover a cutout.{" "}
          <strong>Reprocess this image</strong> applies your choice.
        </p>
      </DocSection>

      <DocSection title="Fix what the cutout got wrong">
        <p>
          Glass, wispy edges and thin subjects close in colour to the background can lose detail.
          Use <strong>Compare</strong> to check the original. In <strong>Brush</strong>, choose
          <strong> Restore</strong> to paint missing parts back from the original image.
        </p>
        <dl>
          <div>
            <dt>Subject</dt>
            <dd>
              Click a piece to remove it, click it again to bring it back, or drag across specks to
              clean several up at once. <strong>Keep largest only</strong> keeps just the main
              piece. <strong>Fix area</strong> re-cuts a box you draw at full detail.
            </dd>
          </div>
          <div>
            <dt>Brush</dt>
            <dd>
              <strong>Erase</strong> paints away anything left behind; <strong>Restore</strong>{" "}
              paints back pixels from your photo, which shows faded underneath. Size is in pixels of
              your image (<Keys k="[" /> and <Keys k="]" />
              ), and a soft edge blends into hair and fur. With a stylus, a lighter touch starts a
              thinner stroke. Zoom up to 800% where you point and hold <Keys k="Space" /> to move
              around. Lower <strong>Flow</strong> to build up edits over several strokes.
              <strong> Mask</strong> shows removed areas in red.
            </dd>
          </div>
          <div>
            <dt>Straight edges</dt>
            <dd>
              Shift-click to connect the last point to the next one. On a touch screen, switch on
              <strong> Line</strong> and tap each endpoint. To draw with the keyboard, turn on Line,
              focus the canvas and use the arrow keys to aim. Hold Shift to move ten pixels at a
              time.
              <Keys k="Enter" /> places each point.
            </dd>
          </div>
          <div>
            <dt>Edges</dt>
            <dd>
              <strong>Feather</strong> softens the edge and <strong>Expand / contract</strong> grows
              or shrinks it. <strong>Edge colour</strong> removes the old background’s tint from the
              rim, such as a green fringe after a green wall.
            </dd>
          </div>
        </dl>
        <p>
          Brush and Subject change nothing until you choose <strong>Apply</strong>;{" "}
          <strong>Cancel</strong> throws the session away. To judge an edge, cycle the view with{" "}
          <Keys k="M" /> (on white, on black, red overlay, mask, edge band), hold <Keys k="Space" />{" "}
          to see the original, or use <strong>Compare</strong>.
        </p>
      </DocSection>

      <DocSection title="Change the background and frame it">
        <p>
          In <strong>Adjust</strong>, the background can stay transparent or become white, black,
          any colour, a two-colour gradient, a blurred copy of the photo (optionally depth-aware, so
          nearby surfaces stay sharper) or an image of your own. Pick a solid colour to enter an
          exact hex value. For a gradient, choose a preset and swap the colours to reverse it.
        </p>
        <p>
          With an image background, drag the frame on its thumbnail to choose the visible area. Zoom
          in for more room to move. <strong>Mirror image</strong> flips only the backdrop.
          <strong> Reset crop</strong> restores its original centred placement.
        </p>
        <p>
          <strong>Subject light &amp; colour</strong> changes only the cutout. Start with Bright,
          Warm or Mono, then adjust exposure, contrast, saturation and warmth. Clear
          <strong> Apply subject adjustments</strong> to compare with those changes turned off. The
          switch affects downloads too. Choose Neutral to reset just these sliders.
        </p>
        <p>
          <strong>Framing &amp; presets</strong> fits the subject to a canvas with adjustable
          padding and position: square, 4:5, 16:9, story, passport photo, product (1600 px), profile
          (512 px), transparent asset (1024 px), Amazon, Etsy and eBay, or trimmed to the subject.
          Use the nine alignment points on a fitted preset to position the subject, or turn it in
          90° steps. Sliders give finer control, and <Keys k="G" /> shows centre and thirds guides.{" "}
          For product, Amazon, Etsy and eBay presets, <strong>Show margin</strong> marks a suggested
          safe area. Quality checks flag subjects that cross it. <strong>Fit to margin</strong>
          recentres the subject and resets scale and rotation. These guides are suggestions from
          Cutout.
        </p>
        <p>
          <strong>Sticker outline</strong> adds a coloured border inside the output frame.
          <strong> Watermark</strong> adds a local PNG, JPEG or WebP logo. Choose a position, size,
          inset and opacity. To copy just the logo, select other images in Batch and return to
          Watermark. <strong>Shadow</strong> adds a contact or cast shadow, and{" "}
          <strong>Colours</strong> recolours or keys out any colour of the cutout.
        </p>
      </DocSection>

      <DocSection title="Reuse a look or compare edits">
        <p>
          In <strong>Adjust → Saved styles</strong>, name a combination of subject colour,
          background and framing. Apply it to one image or the whole batch. Styles leave brush work
          and logos alone. Switch away from an image background before saving a style.
        </p>
        <p>
          Choose <strong>Variants → Keep variant</strong> and try a different edit. Compare the two
          side by side, restore the earlier version or discard it. Undo reverses a restore. The
          comparison is temporary and ends when you replace the cutout or close the workspace.
        </p>
      </DocSection>

      <DocSection title="Make a small image bigger">
        <p>
          AI upscaling (<strong>Enhance</strong>) isn’t available in this version while the licence
          of its models is unconfirmed. To export a bigger image, set a larger width or height in{" "}
          <strong>Adjust</strong> (up to 4096 px a side). That is a standard resize on your device:
          it adds pixels but no detail, so a small image can look soft when enlarged.
        </p>
      </DocSection>

      <DocSection title="Download, copy and share">
        <ul>
          <li>
            <strong>Download</strong> saves the current format in one click; the arrow next to it
            picks another. Choose PNG, JPG or BMP, or SVG for flat art. WebP, AVIF and HEIC appear
            when your browser can encode them.
          </li>
          <li>
            <strong>Adjust</strong> sets the size (up to 4096 px a side), the quality and, under{" "}
            <strong>Quality &amp; file size</strong>, a size limit in kilobytes. Preview export
            checks the exact file before you save it.
          </li>
          <li>
            For an editable mask, choose <strong>Download format → Mask</strong>. This grayscale PNG
            keeps the decoded photo’s orientation and soft edges after brush edits. If the full size
            exceeds this device’s limits, Cutout shows the processed dimensions and scale before you
            choose whether to download. White keeps pixels, black removes them and grey keeps
            partial transparency. Framing and decorations stay out.
          </li>
          <li>
            <strong>Copy</strong> puts the cutout on the clipboard; on phones,{" "}
            <strong>Share</strong> sends it to another app. On a computer you can also drag the
            cutout straight off the canvas.
          </li>
          <li>
            Exports are new images. <strong>Strip metadata</strong> also checks each one for
            leftover data and, when your original carries location, camera or date details, offers{" "}
            <strong>Download original, cleaned</strong>. PNG, JPEG and WebP keep their pixels; other
            formats are saved as PNG. If a file can’t be cleaned, nothing is saved.
          </li>
        </ul>
      </DocSection>

      <DocSection title="Work on several images">
        <p>
          With more than one image open, thumbnails show each one’s progress and you can switch
          between them while the rest are processed. In <strong>Batch</strong>, search filenames,
          filter by status or put images needing attention first. <strong>Select visible</strong>
          keeps any selections outside the filter. Selected ZIP includes those hidden selections.
          Sorting the list keeps the original export order.
        </p>
        <p>
          In <strong>Output sizes</strong>, combine square, portrait and story for a ZIP or clear
          all three to keep each current frame. Check the clipping warnings for each size. Use{" "}
          <code>{"{name}"}</code> and <code>{"{n}"}</code> in the filename pattern. Expand the
          preview to see the final names, including size labels and duplicate numbers.
        </p>
        <p>
          <strong>Batch</strong> applies one image’s settings or a preset to a selection, matches
          framing, retries failures and downloads a ZIP (up to 200 MB), a labelled contact sheet or
          a sprite sheet with a JSON atlas. It can leave out images whose quality check found
          problems. <strong>Stop</strong>, beside the count above the image, stops the rest of a
          batch and keeps the finished cutouts; <strong>Resume</strong> carries on.
        </p>
      </DocSection>

      <DocSection title="Undo and history">
        <p>
          Every edit can be undone with <Keys k="⌘ Z" /> or <Keys k="Ctrl Z" />, up to 40 steps.
          Dragging a slider counts as one step. <strong>Adjust → History</strong> names each step so
          you can jump back several at once. Removal itself and opening new images are not undo
          steps.
        </p>
      </DocSection>

      <DocSection title="Save for later">
        <p>
          Choose <strong>Save workspace → Save project</strong> to move your edits to another
          device. Select <strong>Open project</strong> in an empty workspace. A .cutout file
          includes original images and metadata, results, backgrounds, logos and current edits. It
          can hold 15 raster images, 250 MB total, 8 MB of settings and 100,000 brush and selection
          points. Unfinished removals reopen paused. Undo history and temporary variants stay out.
        </p>
        <p>
          <strong>Save workspace</strong> keeps one workspace in this browser on this device: your
          original files (with any location or camera details they contain), results and settings,
          up to 15 images and 250 MB. Nothing is uploaded or synced. Next time, open{" "}
          <strong>Saved workspace</strong> and choose <strong>Resume saved workspace</strong>, or
          delete it from the same dialog. Browsers can clear this storage, so keep downloads of
          anything important.
        </p>
      </DocSection>

      <DocSection title="Open Cutout from a link">
        <p>
          Other tools can start Cutout with an image and settings, for example{" "}
          <code className="break-all">
            ?src=https://…&amp;preset=amazon&amp;format=webp&amp;bg=white&amp;download=1
          </code>
          . For an image on another site, or a link that downloads automatically, Cutout shows the
          site and asks first. Use the image’s final HTTPS address. The site must allow cross-origin
          access, and the image must be a raster file of 50 MB (50,000,000 bytes) or less.
        </p>
      </DocSection>

      <DocSection title="Browsers and offline use">
        <p>
          Cutout needs a current Chrome, Edge or Firefox, or Safari 16.4 or later (including iPhone
          and iPad). It uses the graphics card through WebGPU where it can and WebAssembly
          otherwise, so speed depends on the device. Browsers that can’t run it show a notice
          instead of downloading anything.
        </p>
        <p>
          On HTTPS or localhost, choose <strong>On-device models → Save app offline</strong> while
          connected. Download the models you need separately and check for verified files before
          going offline. Reopen the same site in this browser without launch parameters. If the
          browser clears files, reconnect to repair the app or download missing models again.
        </p>
      </DocSection>

      <DocSection title="Keyboard shortcuts">
        <div className="doc-table">
          <table>
            <thead>
              <tr>
                <th scope="col">Action</th>
                <th scope="col">Keys</th>
              </tr>
            </thead>
            <tbody>
              {SHORTCUTS.map(([action, keys]) => (
                <tr key={action}>
                  <td>{action}</td>
                  <td>{keys}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          Shortcuts pause while you type in a field. In Brush, <Keys k="E" /> erases, <Keys k="R" />{" "}
          restores and <Keys k="X" /> switches between them.
        </p>
      </DocSection>
    </DocPage>
  );
}

function Keys({ k }: { k: string }) {
  return <kbd className="keycap">{k}</kbd>;
}

const SHORTCUTS: readonly (readonly [string, ReactNode])[] = [
  ["Choose images", <Keys key="o" k="⌘/Ctrl O" />],
  ["Paste an image", <Keys key="v" k="⌘/Ctrl V" />],
  ["Copy the cutout", <Keys key="c" k="⌘/Ctrl C" />],
  ["Download in the current format", <Keys key="s" k="⌘/Ctrl S" />],
  ["Undo", <Keys key="z" k="⌘/Ctrl Z" />],
  ["Redo", <Keys key="sz" k="⌘/Ctrl Shift Z" />],
  ["See the original while held", <Keys key="sp" k="Space" />],
  ["Image information", <Keys key="i" k="I" />],
  ["Next view (white, black, mask…)", <Keys key="m" k="M" />],
  ["Centre and thirds guides", <Keys key="g" k="G" />],
  ["Close the open panel", <Keys key="esc" k="Esc" />],
  ["All shortcuts", <Keys key="q" k="?" />],
];
