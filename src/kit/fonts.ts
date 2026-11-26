import '@fontsource/nunito/600.css';
import '@fontsource/nunito/900.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/800.css';
import 'katex/dist/katex.min.css';
import {useEffect, useState} from 'react';
import {continueRender, delayRender} from 'remotion';

const wanted = ['600 40px Nunito', '900 40px Nunito', '500 40px "JetBrains Mono"', '800 40px "JetBrains Mono"'];

/** Blocks rendering until the fonts exist, so canvas labels never use a fallback. */
export const useFonts = () => {
  const [ready, setReady] = useState(false);
  const [handle] = useState(() => delayRender('Loading fonts'));
  useEffect(() => {
    Promise.all(wanted.map((f) => document.fonts.load(f))).then(() => {
      setReady(true);
      continueRender(handle);
    });
  }, [handle]);
  return ready;
};
