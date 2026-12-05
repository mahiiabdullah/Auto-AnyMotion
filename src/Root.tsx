import {Composition} from 'remotion';
import {newProject, newScene} from './project/catalog.ts';
import {FPS, HEIGHT, WIDTH, frameSize, resolveTimings, totalFrames} from './project/timing.ts';
import type {VideoProps} from './project/types.ts';
import {KitShowcase} from './kit/Showcase';
import {StudioVideo} from './kit/Video';
import {StoryThumbnail} from './story/Thumbnail';
import {StoryLab} from './story/Lab';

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
        ...frameSize(props.project),
      })}
    />
    <Composition
      id="story-thumb"
      component={StoryThumbnail}
      defaultProps={sample}
      fps={FPS}
      width={1280}
      height={720}
      durationInFrames={1}
      calculateMetadata={({props}) => (props.project.aspect === '9:16' ? {width: 1080, height: 1920} : {width: 1280, height: 720})}
    />
    {[0, 1, 2, 3, 4].map((page) => (
      <Composition key={page} id={`story-lab-${page}`} component={StoryLab} defaultProps={{page}} durationInFrames={60} fps={30} width={1920} height={1080} />
    ))}
    <Composition id="kit-showcase" component={KitShowcase} durationInFrames={90} fps={30} width={1920} height={1080} />
  </>
);
