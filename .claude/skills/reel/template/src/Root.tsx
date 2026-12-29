import { Composition } from "remotion";
import { FPS, Reel, ReelProps, sceneFrames } from "./Reel";

const sample: ReelProps = { scenes: [{ type: "title", heading: "Sample", say: "Sample reel.", seconds: 3 }] };

export const Root = () => (
  <Composition
    id="Reel"
    component={Reel}
    width={1080}
    height={1920}
    fps={FPS}
    durationInFrames={90}
    defaultProps={sample}
    calculateMetadata={({ props }) => ({
      durationInFrames: props.scenes.reduce((total, s) => total + sceneFrames(s), 0),
    })}
  />
);
