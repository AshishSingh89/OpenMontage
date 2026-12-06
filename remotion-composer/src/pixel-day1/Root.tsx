import React from "react";
import { Composition, staticFile } from "remotion";
import { Day1 } from "./Day1";
// length and frame rate come from the scenario copy in the public folder
const meta = async () => {
  const sc = await fetch(staticFile("scenario.json")).then((r) => r.json());
  return { durationInFrames: Math.round(sc.meta.duration * sc.meta.fps), fps: sc.meta.fps };
};
export const Root: React.FC = () => (
  <Composition id="Day1" component={Day1} durationInFrames={4380} fps={30} width={1080} height={1920} calculateMetadata={meta} />
);
