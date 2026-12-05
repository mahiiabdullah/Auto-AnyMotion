import '@fontsource/nunito/600.css';
import '@fontsource/nunito/900.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/800.css';
import '@fontsource/noto-sans-bengali/600.css';
import '@fontsource/noto-sans-bengali/900.css';
import '@fontsource/noto-sans-devanagari/600.css';
import '@fontsource/noto-sans-devanagari/900.css';
import '@fontsource/anek-bangla/500.css';
import '@fontsource/anek-bangla/700.css';
import '@fontsource/anek-bangla/800.css';
import 'katex/dist/katex.min.css';
import {useEffect, useState} from 'react';
import {continueRender, delayRender} from 'remotion';

const wanted: [string, string?][] = [
  ['600 40px Nunito'], ['900 40px Nunito'], ['500 40px "JetBrains Mono"'], ['800 40px "JetBrains Mono"'],
  // Bengali and Hindi text (the fonts only cover their own scripts, so load them with a sample).
  ['600 40px "Noto Sans Bengali"', 'অআ'], ['900 40px "Noto Sans Bengali"', 'অআ'],
  ['600 40px "Noto Sans Devanagari"', 'अआ'], ['900 40px "Noto Sans Devanagari"', 'अआ'],
  // Story videos: bold rounded Bengali and Latin for captions, bubbles and cards.
  ['500 40px "Anek Bangla"', 'অআ Ab'], ['700 40px "Anek Bangla"', 'অআ Ab'], ['800 40px "Anek Bangla"', 'অআ Ab'],
];

/** Blocks rendering until the fonts exist, so canvas labels never use a fallback. */
export const useFonts = () => {
  const [ready, setReady] = useState(false);
  const [handle] = useState(() => delayRender('Loading fonts'));
  useEffect(() => {
    Promise.all(wanted.map(([f, text]) => document.fonts.load(f, text))).then(() => {
      setReady(true);
      continueRender(handle);
    });
  }, [handle]);
  return ready;
};
