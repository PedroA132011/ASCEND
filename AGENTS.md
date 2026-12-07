# ascend

React + Vite + Tailwind CSS project for ASCEND (Sistema de Evolução Pessoal).

## Project Structure

- `src/main.tsx` - React entrypoint; imports `src/index.css` and mounts `src/App.tsx` into the `#root` element
- `src/App.tsx` - Primary application component and module shell
- `src/storage.ts` - Local persistence layer using `localStorage` and `IndexedDB` with schema versioning and JSON backup import/export
- `src/OperationPages.tsx` - Missions, Objectives, Habits, and Rewards modules
- `src/PlayerSystems.tsx` - Focus timer, Statistics charts, Achievements, and Settings/Backup modules
- `src/CommunityPages.tsx` - Community views adapted for local independent mode (Public Profile, Local Ranking, Privacy Controls)
- `src/SystemWindows.tsx` - Holographic dialogs, initialization opening, milestone modals, and notification center
- `src/index.css` - Global CSS entrypoint and Tailwind CSS v4 import
- `index.html` - Vite HTML shell containing the `#root` element and loading `src/main.tsx`
- `package.json` - Project dependencies and scripts (`dev`, `build`, `preview`, `format`)
- `vite.config.ts` - Vite configuration with React, Tailwind CSS v4, and the `@` alias for `src`
- `.mise.toml` - Toolchain versions for Node.js and pnpm

## Dependencies

- Runtime: React 19 and React DOM 19
- Styling: Tailwind CSS v4 with the `@tailwindcss/vite` plugin
- Build tooling: Vite 8, TypeScript 5.7, and `@vitejs/plugin-react`
- Formatting: oxfmt

## Styling

This project uses **Tailwind CSS v4** through the `@tailwindcss/vite` plugin configured in `vite.config.ts`. `src/index.css` imports Tailwind with `@import 'tailwindcss';`. Put global element styles inside `@layer base { ... }` so Tailwind utility classes keep working properly.
