import {ImageResponse} from "next/og";
import {Logo} from "@/app/components/Logo";

async function loadPublicSans() {
  const css = await (await fetch("https://fonts.googleapis.com/css2?family=Public+Sans:wght@400&display=swap")).text();
  const url = css.match(/src: url\((.+?)\) format\('(?:opentype|truetype)'\)/)?.[1];
  const font = url && (await fetch(url));
  if (!font || !font.ok) throw new Error("Couldn't load the font");
  return font.arrayBuffer();
}

/** The picture shown when someone shares a link to the app. */
export async function GET() {
  try {
    return new ImageResponse(
      (
        <div style={{width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 56, background: "#151316", color: "#ffffff", fontFamily: "Public Sans"}}>
          <Logo size={200} />
          <div style={{display: "flex", flexDirection: "column"}}>
            <div style={{fontSize: 104, letterSpacing: -2, lineHeight: 1.1}}>Quiz Drawer</div>
            <div style={{fontSize: 36, marginTop: 12, color: "#b3b1b5"}}>A private study tool for you and your AI agent</div>
          </div>
        </div>
      ),
      {width: 1200, height: 630, fonts: [{name: "Public Sans", data: await loadPublicSans(), weight: 400}]}
    );
  } catch (error) {
    console.error("Preview image failed:", error);
    return new Response("Failed to generate the image", {status: 500});
  }
}
