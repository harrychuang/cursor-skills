// shots.mjs — what to film. Copied into the working folder by init.sh; edit it, then:
//   node <skill>/scripts/capture.mjs shots.mjs            (all)
//   node <skill>/scripts/capture.mjs shots.mjs --clips jp- (re-take some)
// Find story ids with: node <skill>/scripts/capture.mjs --index https://your-storybook.example
//
// clips  → video/seq/<name>/ frames + clips/<name>.json cursor events.  { name, url, w, h, dpr, dur, settle, label, prep, actions }
//          w×h is the CSS viewport; frames are scaled to 1920 wide, so a 960×540 dpr 2 clip is sharp at 2× zoom.
//          actions(page, m): drive the page with m.at(sec), m.move, m.click, m.clickSel, m.hoverSel, m.drag, m.key, m.type —
//          every call is logged so the video draws the cursor, the click ripple and the key caps itself.
// stills → stills/<name>.png and stills/crop-<name>.png (the component alone).  { name, url, w, h, dpr, full, crop, label }
// boxes  → stills/<name>.png (2×) + clips/<name>.boxes.json, the parts of a composed page for the Assemble scene. { name, url, prefix }
// label  → the real story path shown small in the corner; filled from the Storybook index when left out.
export default ({ iframe, manager, sleep }) => {
  const A = 'https://design-system-a.example.app', B = 'https://design-system-b.example.app';
  return {
    clips: [
      // a component that moves on its own: small viewport, high dpr, so a close-up stays sharp
      { name: 'a-vinyl', url: iframe(A, 'components-assets-vinylrecord--playing'), w: 960, h: 540, dpr: 2, dur: 6 },
      // a full page with a cursor using it
      { name: 'a-music', url: iframe(A, 'pages-musicplayer--default'), w: 1920, h: 1080, dur: 9,
        actions: async (p, m) => {
          await m.at(0.8); await m.clickSel(p, 'button[aria-label="Play"]', 900);
          await m.at(3.6); const rows = await p.$$('.music-player__row'); const b = await rows[2].boundingBox();
          await m.click(p, b.x + b.width / 2, b.y + b.height / 2, 900);
        } },
      // the Storybook UI itself: changing Controls live (the "polish a component" beat)
      { name: 'm-a-vinyl', url: manager(A, 'components-assets-vinylrecord--playing'), w: 1920, h: 1080, dur: 8.5, settle: 4500,
        label: 'Components / Assets / VinylRecord — Playing · Controls',
        actions: async (p, m) => {
          const vals = await p.$$eval('#control-tone option', os => os.map(o => o.value).filter(Boolean));
          await m.at(1.0); await m.clickSel(p, '#control-tone', 600); await p.select('#control-tone', vals[1]);
          await m.at(2.6); await p.select('#control-tone', vals[vals.length - 1]);
          await m.at(4.0); await m.clickSel(p, '#control-spinSeconds', 600);
          await p.click('#control-spinSeconds', { clickCount: 3 }); await m.type(p, '0.6', 120); await p.keyboard.press('Tab');
        } },
      // dragging a range control on a Docs page (controls live inside the preview iframe)
      { name: 'm-b-pixel', url: manager(B, 'components-media-pixelationimg--docs', 'docs'), w: 1920, h: 1080, dur: 8, settle: 5000,
        actions: async (p, m) => {
          const f = p.frames().find(f => f.url().includes('iframe.html'));
          const s = await (await f.$('#control-pixelSize')).boundingBox();
          const X = v => s.x + ((v - 1) / 99) * s.width, Y = s.y + s.height / 2, path = [];
          for (let v = 40; v >= 3; v -= 1.5) path.push([X(v), Y]); for (let v = 3; v <= 70; v += 2.5) path.push([X(v), Y]);
          await m.at(0.6); await m.drag(p, X(40), Y, path, 4200);
        } },
      // keyboard play: key caps appear in the video (FullBleed { keys: true })
      { name: 'b-welcome', url: iframe(B, 'welcome-start--welcome'), w: 1920, h: 1080, dur: 10,
        actions: async (p, m) => {
          await m.at(1.0); await m.clickSel(p, '.welcome__start', 900);
          let t = 3.0; for (const k of ['ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowRight']) { await m.at(t); await m.key(p, k); t += 0.7; }
        } },
    ],
    stills: [
      // one per variant: the Numeral "specimens" grid and the close-ups use the crops
      ...['highlight', 'coin', 'tilted'].map(v => ({ name: `a-${v}-stamp`, url: iframe(A, `components-feedback-stampbadge--${v}`), w: 960, h: 540, dpr: 3 })),
      { name: 'a-tokens', url: iframe(A, 'foundations-tokens--overview'), w: 1600, h: 900, dpr: 1.5, full: true },
    ],
    boxes: [
      { name: 'assemble-music', url: iframe(A, 'pages-musicplayer--default'), prefix: 'music-player__' },
    ],
  };
};
