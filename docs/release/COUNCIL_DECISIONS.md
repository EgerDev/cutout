# Candidate decisions

## Release scope

Keep the existing 0.1.0 first-release line. Identify local candidates by commit. The app has a working import-to-export path and a public platform history, but compatibility, model rights and archive contents must be evaluated on the candidate. A major-version commitment would outrun that evidence. Release authorization is separate from technical acceptance.

## Offline operation and hosting

Keep local execution, explicitly requested remote imports, per-origin model caching and opt-in workspace persistence. Cached models can survive a reload. Starting a new offline visit also needs the app shell, lazy chunks and runtime. The manifest alone cannot provide that guarantee. A service worker would need atomic updates across the shell, lazy editor/decoder chunks and their integrity expectations, a quota/eviction policy and tests for recovery from interrupted updates. Defer full offline startup (P3). Local self-hosting remains available. At 90–192 MB per first photo model, 1,000 cold clients downloading one variant consume roughly 90–192 GB before HTTP overhead or fallback variants. This is a traffic estimate, not a hosting quote.

## Model identity and rights

Keep the removal model revisions for the candidate. A version pin identifies a revision but does not authenticate the response from a configured mirror. The same pre-cache hook used by removal now covers both Depth Anything V2 Small JSON files and all three ONNX precision variants. Digests come from the pinned Hugging Face JSON bytes and LFS object IDs. On secure origins, cached and downloaded buffers must match before use. Plain HTTP LAN development lacks WebCrypto and has a documented weaker trust boundary.

The historical Swin2SR ×2/×4 publisher-grant question requires independent review. An upstream license and a separate browser download alone do not establish the converted publisher's terms. Exclude those conversions from enabled distribution unless provenance supports them. Preserve historical notices.

## Independent findings

The GPU and CPU photo runs identified genuinely weak mattes for transparent and fine objects. Keep BiRefNet and ISNet, document the failure cases and provide the existing brush recovery path. No comparative trial here establishes that a different licensed checkpoint would improve both providers. The published BiRefNet conversion and weight author declare MIT. The same author's account of DIS5K training-data permissions leaves broader commercial clearance open. The candidate archives and images contain neither weights nor training images. The mirror carries upstream attribution and license texts. Operators considering commercial redistribution should review the specific upstream discussion. [Upstream statement](https://github.com/ZhengPeng7/BiRefNet/issues/331)

The baseline security review found no current npm advisory requiring an upgrade. Keep the patched Transformers.js/ORT combination. The independently reviewed action updates in PR 15 passed CI but are routine maintenance, so no dependency PR is needed to cut this candidate. The package workflow and local test enforce full-length action pins. Repository-level enforcement remains an owner setting.

The supplied proxy now omits request access logs. A launch link's query can itself carry a private URL. Suppressing the access log avoids storing it in routine traffic logs, with ordinary server errors still available for diagnosis. Self-hosters can configure their own logging and retention.

## Product presentation

The Cutout-specific Paper file has one empty page, zero artboards and no design tokens. Use the running editor and the existing design document as the visual reference. A screenshot of the actual editor using the project sample can demonstrate the complete primary workflow without introducing another asset license. Defer a demo video (P3) until a static screenshot proves insufficient for a specific user task. [Cutout Paper file](https://app.paper.design/file/01M5PM8NTY44CHNPMKVNG630AQ/p-1-0)

## Final model and editor decisions

The application refuses both Swin2SR conversions before worker creation, model preparation or inference. The mirror and its uptime check enumerate only enabled models. Clear remains available for files cached by earlier versions. Existing enhanced images remain editable. Ordinary export resizing covers requests for specific output dimensions. Restoring neural enhancement would require rights for the exact conversion and a quality and resource comparison.

The independent quality review found a release-branch regression in empty-mask recovery. A 7-pixel-wide subject on a 1000 × 1000 test image changed from 1.042% sampled coverage to 0.700% under a full-resolution read, crossing the 0.8% recovery threshold. Restoring the original 96-pixel cap on each axis also avoids a 48 MB RGBA read on a 12 MP image. Baseline and corrected browser probes used 36,864 bytes, kept the subject and closed the bitmap once. The normal removal test now checks the sample dimensions.

The mobile walkthrough found that the Brush and Subject canvases could collapse to two pixels in landscape. Keep the image and Apply action visible on short viewports. Use the existing styles and controls elsewhere. [Editor audit](PRODUCT_AUDIT.md)
