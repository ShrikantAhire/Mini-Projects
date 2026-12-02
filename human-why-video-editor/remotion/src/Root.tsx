import React from 'react';
import { Composition } from 'remotion';
import { Project1 } from './Project1';

export const Root: React.FC = () => (
  <Composition id="Project1" component={Project1} durationInFrames={900} fps={30} width={1080} height={1920} />
);
