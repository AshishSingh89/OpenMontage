import React from "react";
import { Composition, registerRoot } from "remotion";
import { Demo } from "./Demo";

registerRoot(() => <Composition id="SkeletonDemo" component={Demo} durationInFrames={240} fps={30} width={1280} height={720} />);
