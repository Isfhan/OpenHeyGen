/** Feature registry. Adding a page = one file in pages/ and one line here. */
import { AudioLines, Blocks, Clapperboard, Film, House, Languages, LayoutGrid, LayoutTemplate, Palette, Sparkles, UserRound, type LucideIcon } from 'lucide-react';
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

export interface Feature { page: string; label: string; icon: LucideIcon; group: 'main' | 'assets' | 'hidden'; Page: LazyExoticComponent<ComponentType> }
export const features: Feature[] = [
  { page: 'home', label: 'Home', icon: House, group: 'main', Page: lazy(() => import('./pages/home.tsx')) },
  { page: 'projects', label: 'Projects', icon: Clapperboard, group: 'main', Page: lazy(() => import('./pages/projects.tsx')) },
  { page: 'agent', label: 'Video Agent', icon: Sparkles, group: 'main', Page: lazy(() => import('./pages/agent.tsx')) },
  { page: 'apps', label: 'Apps', icon: LayoutGrid, group: 'main', Page: lazy(() => import('./pages/apps.tsx')) },
  { page: 'avatars', label: 'Avatars', icon: UserRound, group: 'assets', Page: lazy(() => import('./pages/avatars.tsx')) },
  { page: 'voices', label: 'Voices', icon: AudioLines, group: 'assets', Page: lazy(() => import('./pages/voices.tsx')) },
  { page: 'templates', label: 'Templates', icon: LayoutTemplate, group: 'assets', Page: lazy(() => import('./pages/templates.tsx')) },
  { page: 'brand', label: 'Brand', icon: Palette, group: 'assets', Page: lazy(() => import('./pages/brand.tsx')) },
  { page: 'videos', label: 'Videos', icon: Film, group: 'hidden', Page: lazy(() => import('./pages/videos.tsx')) },
  { page: 'translate', label: 'Translate', icon: Languages, group: 'hidden', Page: lazy(() => import('./pages/translate.tsx')) },
  { page: 'settings', label: 'AI sources', icon: Blocks, group: 'hidden', Page: lazy(() => import('./pages/settings.tsx')) },
];
export const Studio = lazy(() => import('./editor/studio.tsx'));
