# True 4K test (2026-12-07)

One clip bought on Markus's Dec 7 yes (cap 5 credits): demo-property t-03 (entry hall to living room, 5.04 s), MCP `upscale_video`, provider bytedance, preset aigc, 4k, 24 fps, source = the Kling job `39422924-e49c-4423-af33-35d5b4aab865` (1924x1076).

## Price (the MCP has no preview, so it was bought to find out)
- Balance 9.05 -> 5.02 = **4.03 credits (about $0.20) for 5.04 s, i.e. 0.8 credit per second.** Ledgered in `docs/higgsfield_spend.jsonl` (job `adc51351`).
- Matches Higgsfield's published rate for ByteDance Upscale Standard, 4K: 0.8 credit/s (Pro would be 7.5/s, 37.5 per clip; Topaz 2160p is listed at 1.0/s, about 5 per clip). Source: https://higgsfield.ai/@eduinr/blogs/complete-guide-to-ai-image-video-upscaling-in-higgsfield and https://higgsfield.ai/blog/best-ai-video-upscalers-2026 (web search summary, rates not re-checked on the pricing page). Topaz was not bought.
- fps above 30 doubles the cost, so stay at 24.

## Result, same frame (2.5 s in), three versions
Files: `out/demo-property/true4k/t-03.bytedance4k.mp4` (3864x2160, 24 fps, h264, 21 Mbps, 13.5 MB); side-by-side crop `out/demo-property/true4k/crop_compare.jpg` (left Kling original, middle CLI `video_upscale` 1080p clean-up, right true 4K).
- Original Kling 1924x1076, 16 Mbps: soft.
- CLI 1080p clean-up (2 credits): 1920x1072, visibly crisper but a bit over-sharpened/crunchy (marble veining and the painting edges look etched).
- True 4K (4.03 credits): 3864x2160, cleaner and more natural than the clean-up, no new artefacts or room changes seen on this frame, edges stay straight (frame edge, fireplace, picture frame). It is a resolution bump with a slightly painterly smoothing, not new real detail, since the Kling source is itself about 1080p of AI video.
- Only one frame and one clip were inspected; no motion/flicker check beyond that.

## Cost of doing the whole sample in 4K
Seven clips in the cut at 4.03 credits = about 28 credits (about $1.38). Credits left now: 5.02, so the rest cannot be bought until credits are topped up. Native Kling `mode 4k` is 30 credits per 5 s clip (7x more), so upscaling is the cheap route.

## Verdict
Worth doing only when a client asks for 4K delivery. For outreach (phones, Instagram, listing sites) the 1080p clean-up already in `~/RealEstate/Sample/walkthrough-16x9.mp4` is enough. If a client does want 4K: re-upscale the approved clips from the original Kling jobs (not from the 1080p clean-up) with this recipe, about 4 credits per 5 s clip, then re-cut at 3840x2160 (`edit.py` renders at the clips' size; check first).
