export type Topic = 'recolte' | 'recette' | 'coulisses';
export const TOPICS: { id: Topic; label: string }[];
export const MAX_VIDEO_PRODUCTS: number;
export function topicOf(v: unknown): Topic | '';
export function videoProducts(list: unknown, known: string[]): string[];
export function firstName(name: unknown): string;
