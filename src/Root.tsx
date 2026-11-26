import {Composition} from 'remotion';
import {newProject, newScene} from './project/catalog.ts';
import {FPS, HEIGHT, WIDTH, resolveTimings, totalFrames} from './project/timing.ts';
import type {VideoProps} from './project/types.ts';
import {KitShowcase} from './kit/Showcase';
import {StudioVideo} from './kit/Video';

const sample: VideoProps = {
  slug: 'sample',
  project: {...newProject('Sample'), scenes: [newScene('title')]},
  timings: {},
  data: null,
};

export const Root = () => (
  <>
    <Composition
      id="studio"
      component={StudioVideo}
      defaultProps={sample}
      fps={FPS}
      width={WIDTH}
      height={HEIGHT}
      durationInFrames={FPS}
      calculateMetadata={({props}) => ({
        durationInFrames: totalFrames(props.project, resolveTimings(props.project, props.timings ?? {})),
      })}
    />
    <Composition id="kit-showcase" component={KitShowcase} durationInFrames={90} fps={30} width={1920} height={1080} />
  </>
);
