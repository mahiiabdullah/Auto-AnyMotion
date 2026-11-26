import {AbsoluteFill} from 'remotion';
import {Network, Tensor} from './blocks';
import {useFonts} from './fonts';
import {Human} from './Human';
import {Mascot} from './Mascot';
import {Bars, Code, Equation, Title} from './overlay';
import {SceneContext} from './scene';
import {Stage3D} from './Stage3D';
import {Background} from './Video';

const scene = {id: 'showcase', durationInFrames: 90, audio: null, manim: null, cues: {}, words: [], mouth: []};

/** Every kit part on one screen, for checking changes to the kit. */
export const KitShowcase = () => {
  if (!useFonts()) return null;
  return (
    <SceneContext.Provider value={{scene, data: {}}}>
      <AbsoluteFill>
        <Background />
        <Stage3D>
          <Tensor position={[-4.6, 0.4, 0]} values={[[0.1, 0.7, 0.2], [0.9, 0.05, 0.4], [0.3, 0.5, 1]]} />
          <Network position={[1.2, 0.6, 0]} layers={[3, 4, 2]} gapX={2} signal={0.7} />
          <Mascot position={[6.6, -2.1, 0]} scale={0.8} mood="point" turn={-0.35} />
          <Human position={[4.2, -1.9, 0]} mood="happy" turn={-0.15} />
        </Stage3D>
        <Title top={30} size={72}>Kit showcase</Title>
        <Equation tex={'\\mathrm{softmax}(z)_i = \\frac{e^{z_i}}{\\sum_j e^{z_j}}'} left={80} bottom={60} size={42} />
        <Code code={'def relu(x):\n    return max(0, x)'} left={760} bottom={60} size={30} />
        <Bars values={[1, 2, 4]} labels={['a', 'b', 'c']} right={60} top={140} height={150} />
      </AbsoluteFill>
    </SceneContext.Provider>
  );
};
