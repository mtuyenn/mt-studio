// A compact runtime contract replaces full technical books in artist requests.
export async function motionDirection(){return `
Remotion scene contract v2:
export default function Scene(props). 1080x1920 video / 1080x1350 post, 30 fps.
Use frame-driven interpolate/spring with useCurrentFrame and useVideoConfig. No wall clock, network, CSS animation, random state or Audio. A post is complete at frame 0.
@studio/video exports Reveal({from:number=0,frames:number=16,distance:number=36,style,children}), Panel({style,children}), Title({style,children}); from is the numeric start frame, not a direction string. Use distance to control travel. Use them for ordinary entrances and typography. Original drawings and layouts remain free.
Backend paints scene.backdrop BEFORE foreground. Keep the scene root transparent when backdrop is supplied; never hide the real document/image behind an opaque full-screen element.
Props: mediaUrl, cues, resolveCue(phrase), cueFrame(phrase,fallbackFrame), sceneDurationInFrames, speechDurationInFrames, durationInFrames, narration, frame, fps. cueFrame results and resolveCue(...).at are ALREADY FRAMES; do not multiply them by fps. Use cueFrame/resolveCue only; estimates are not measured word timing.
Use approved screenText/narration for factual wording. Never add data, rates, dates, performance claims or chart labels. Illustrations may be highly detailed and expressive; they must not imply invented data. Do not animate factual counters through false values.
Keep legibility and useful framing at scene start/end. Preserve selected motion/transitions when only a background changes. Fonts: Be Vietnam Pro, Montserrat, Playfair Display.
For instructional imagery, check the native size of the selected crop, not the size of the original sheet. If a tiny raster UI or diagram would be unreadable enlarged, draw the verified instructional elements at the final display size using JSX/SVG and exactly approved labels. Leave unreadable details out. Do not invent first-party screenshots or substitute an illustration for required documentary evidence.
Choose material, light, environment and layout from this video's identity. No fixed sector-to-template mapping. Reference techniques are optional, never facts or mandatory style.
`;}
