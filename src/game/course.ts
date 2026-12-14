import { resolveLevel } from './level';
import type { CourseFile, LevelFile, ResolvedLevel } from './types';

export interface Course {
  file: CourseFile;
  levels: Map<string, ResolvedLevel>;
}
export interface LevelRef {
  course: Course;
  chapterIndex: number;
  levelIndex: number;
  level: ResolvedLevel;
}

// Adding a course = adding a folder with course.json and levels/*.json.
const courseFiles = import.meta.glob<CourseFile>(
  '../content/courses/*/course.json',
  { eager: true, import: 'default' },
);
const levelFiles = import.meta.glob<LevelFile>(
  '../content/courses/*/levels/*.json',
  { eager: true, import: 'default' },
);

export function loadCourses(): Course[] {
  const courses: Course[] = [];
  for (const path of Object.keys(courseFiles).sort()) {
    const file = courseFiles[path];
    const dir = path.slice(0, -'course.json'.length);
    const levels = new Map<string, ResolvedLevel>();
    for (const chapter of file.chapters) {
      for (const id of chapter.levels) {
        const levelFile = levelFiles[`${dir}levels/${id}.json`];
        if (!levelFile)
          throw new Error(`course ${file.id}: missing level ${id}`);
        if (levelFile.id !== id) {
          throw new Error(`level file ${id}.json has id ${levelFile.id}`);
        }
        levels.set(id, resolveLevel(levelFile, file.renderer));
      }
    }
    courses.push({ file, levels });
  }
  return courses;
}

export function findLevel(courses: Course[], id: string): LevelRef | undefined {
  for (const course of courses) {
    const level = course.levels.get(id);
    if (!level) continue;
    const chapters = course.file.chapters;
    for (let chapterIndex = 0; chapterIndex < chapters.length; chapterIndex++) {
      const levelIndex = chapters[chapterIndex].levels.indexOf(id);
      if (levelIndex >= 0) {
        return { course, chapterIndex, levelIndex, level };
      }
    }
  }
  return undefined;
}

export function nextLevelId(course: Course, id: string): string | undefined {
  const ids = course.file.chapters.flatMap((c) => c.levels);
  const i = ids.indexOf(id);
  return i >= 0 ? ids[i + 1] : undefined;
}
