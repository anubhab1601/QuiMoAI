export type FieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'select'
  | 'multiselect'
  | 'boolean';

export type OutputType = 'structured' | 'text' | 'image';

export interface ModelField {
  name: string;
  label: string;
  type: FieldType;
  required: boolean;
  placeholder?: string;
  defaultValue?: string | number | boolean | string[];
  options?: string[];
  min?: number;
  max?: number;
}

export interface MiniModel {
  id: string;
  name: string;
  description: string;
  category: string;
  capability: string;
  ctaLabel: string;
  outputType: OutputType;
  tags?: string[];
  systemPrompt: string;
  inputSchema: {
    fields: ModelField[];
  };
  createdAt: string;
  lastUsedAt: string | null;
  runCount: number;
  isPreset?: boolean;
}

export interface StructuredOutputData {
  title: string;
  subtitle?: string;
  columns: string[];
  rows: string[][];
  notes?: string;
}

export interface PosterShape {
  type: 'circle' | 'rect' | 'ring' | 'line' | 'triangle';
  x: number;
  y: number;
  size: number;
  color: string;
  opacity: number;
  rotation?: number;
}

export interface PosterOutputData {
  title: string;
  subtitle: string;
  dateOrMeta: string;
  tagline: string;
  layout: 'geometric' | 'editorial' | 'minimal' | 'bold';
  palette: {
    background: string;
    surface: string;
    primary: string;
    accent: string;
    text: string;
    mutedText: string;
  };
  shapes: PosterShape[];
}

export interface ModelRun {
  id: string;
  modelId: string;
  inputs: Record<string, string | number | boolean | string[]>;
  outputType: OutputType;
  structuredData?: StructuredOutputData;
  textData?: string;
  posterData?: PosterOutputData;
  executedAt: string;
  durationMs: number;
}
