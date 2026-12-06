import React from "react";
import { Composition } from "remotion";
import { Day1 } from "./Day1";
export const Root: React.FC = () => (
  <Composition id="Day1" component={Day1} durationInFrames={4380} fps={30} width={1080} height={1920} />
);
