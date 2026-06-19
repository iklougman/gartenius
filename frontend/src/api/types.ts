import type { Rule, Basis } from '@/pricing/engine';
import type { Command } from '@/editor/commands';
import type { TypeMeta } from '@/editor/catalog';

/** GET /v1/projects/{id} and POST .../commands responses. */
export interface ProjectState {
  projectId: string;
  version: number;
  doc: unknown; // serialized SceneState
}

export interface CatalogProduct {
  id: string;
  name: string;
  objectType: string;
}

/** GET /v1/catalog/bundle */
export interface CatalogBundle {
  region: string;
  catalogVersion: number;
  products: CatalogProduct[];
  rules: Rule[];
  /** DB-driven type metadata; overrides the static catalog at runtime. */
  types?: TypeMeta[];
}

export interface QuoteLineItem {
  objectId: string;
  description: string;
  kind: 'material' | 'labor';
  task?: string;
  basis: Basis;
  quantityMilli: number;
  unit: string;
  rateCents: number;
  amountCents: number;
  ruleId: string;
  ruleVersion: number;
}

/** POST /v1/projects/{id}/quotes */
export interface Quote {
  id: string;
  projectId: string;
  atSeq: number;
  catalogVersion: number;
  regionCode: string;
  season?: string;
  contractorId?: string;
  status: string;
  totalCents: number;
  currency: string;
  lines: QuoteLineItem[];
  createdAt: string;
}

/** Body of POST .../commands (the autosave batch). */
export interface AppendCommandsRequest {
  expectedVersion: number;
  commands: Command[];
  doc: unknown;
}
