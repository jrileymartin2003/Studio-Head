---
name: reel
description: Use when the user types /reel or asks for a short vertical explainer video (Reel, TikTok, Short) from a topic.
---

# Reel from one line

Input: a topic in one line. Output: a 1080x1920 MP4 with voiceover and captions. Not part of the Studio Head app.

1. **Script.** Write `reel.json` in a new folder outside the repo (format below). 20 to 45 seconds, 4 to 7 scenes. Scene 1 is the hook. Check every fact and number; drop what you cannot support. Show the script to the user before spending voice credits.
2. **Voice.** For each scene, call ElevenLabs `creative_generate_speech` with its `say` text, same `voice_id` every time (from `creative_list_voices`). Use `generations_count: 1`. Poll until done, download each file next to `reel.json` (from `fallback_download_url`; cloud sessions block the first link), and set the scene's `audio` to the file name. Copy the status result's `words` array (`text`, `start`, `end`; audio tags removed) into the scene's `words`. No ElevenLabs: leave `audio` out and say the video is silent.
3. **Render.** `node .claude/skills/reel/scripts/render.mjs <folder>/reel.json`. It writes `<folder>/reel.mp4`.
4. **Look.** Extract a frame from each scene with ffmpeg and view them. Fix overlaps or clipped text, then render again.
5. **Deliver** the MP4 with SendUserFile. Post or schedule only if asked, using 1Social (`preview_post` first).

## reel.json

```json
{
  "accent": "#7CF2C3",
  "scenes": [
    { "type": "title", "heading": "Short hook", "say": "Spoken words.", "audio": "1.mp3" },
    { "type": "list", "heading": "Three parts", "items": ["One", "Two", "Three"], "say": "..." },
    { "type": "stat", "value": 87, "suffix": "%", "heading": "what it counts", "say": "..." },
    { "type": "flow", "heading": "How it works", "items": ["Touch", "Signal", "Screen"], "say": "..." },
    { "type": "compare", "heading": "Old vs new", "left": "Old way", "right": "New way", "say": "..." }
  ]
}
```

Keep headings under 40 characters, list and flow items under 24 (at most 4), compare sides under 20. A topic that needs a real drawing: copy `template/` into the video's folder, add a scene type in `src/Reel.tsx`, and pass `--template <that copy>`.

## Limits

- Without `words`, caption timing is estimated from word length.
- Remotion is free for individuals and companies of up to 3 people; larger ones need a license.
