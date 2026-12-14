import type { Op, Step, Tensor } from '../engine';

export interface AxisInfo {
  name: string;
  size: number;
}
export type Renderer = 'tiles' | 'pixels';
export type Fill = 'arange' | { values: number[] } | { image: 'letters' };
export interface LevelFile {
  id: string;
  title: string;
  start: { shape: number[]; axes: string[]; fill?: Fill };
  solution: Step[];
  allowed_ops: Op[];
  intro?: string;
  hints: string[];
  renderer?: Renderer;
}
export interface ChapterFile {
  id: string;
  title: string;
  levels: string[];
}
export interface CourseFile {
  id: string;
  title: string;
  renderer: Renderer;
  chapters: ChapterFile[];
}
export interface ResolvedLevel {
  file: LevelFile;
  start: Tensor;
  startAxes: AxisInfo[];
  target: Tensor;
  par: number; // solution.length
  renderer: Renderer; // level's, else course's
}
