/** Tool registry. Adding a tool = one file in panels/ and one line here. */
import { Captions, ImagePlus, Layers, LayoutTemplate, Music, Shapes, Sparkles, UserRound, type LucideIcon } from 'lucide-react';
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

export interface Tool { id: string; label: string; icon: LucideIcon; Panel: LazyExoticComponent<ComponentType> }
export const tools = [
  { id: 'avatar', label: 'Avatar', icon: UserRound, Panel: lazy(() => import('./panels/avatar.tsx')) },
  { id: 'ai', label: 'AI tools', icon: Sparkles, Panel: lazy(() => import('./panels/ai.tsx')) },
  { id: 'media', label: 'Media', icon: ImagePlus, Panel: lazy(() => import('./panels/media.tsx')) },
  { id: 'elements', label: 'Elements', icon: Shapes, Panel: lazy(() => import('./panels/elements.tsx')) },
  { id: 'music', label: 'Music', icon: Music, Panel: lazy(() => import('./panels/music.tsx')) },
  { id: 'captions', label: 'Captions', icon: Captions, Panel: lazy(() => import('./panels/captions.tsx')) },
  { id: 'templates', label: 'Templates', icon: LayoutTemplate, Panel: lazy(() => import('./panels/templates.tsx')) },
  { id: 'layers', label: 'Layers', icon: Layers, Panel: lazy(() => import('./panels/layers.tsx')) },
] as const satisfies Tool[];
export type ToolId = (typeof tools)[number]['id'];
