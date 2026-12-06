import React from "react";
import { Composition, staticFile } from "remotion";
import { Intro } from "./Intro";
const meta = async ({ props }: { props: { dir?: string } }) => {
  const sc = await fetch(staticFile(`${props.dir ?? "intro"}/scenario.json`)).then((r) => r.json());
  return { durationInFrames: Math.round(sc.meta.duration * sc.meta.fps), fps: sc.meta.fps };
};
export const Root: React.FC = () => <Composition id="Intro" component={Intro} durationInFrames={4665} fps={30} width={1080} height={1920} calculateMetadata={meta} defaultProps={{ dir: "intro" }} />;
