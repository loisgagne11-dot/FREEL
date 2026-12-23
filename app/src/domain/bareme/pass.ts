import { type Euros, euros } from '../types';

/**
 * Le plafond annuel de la sécurité sociale, une seule table pour les cotisations
 * au réel (`tns.ts`) et l'épargne retraite.
 *
 * 2025 : circulaire Cnav n° 2025-14 ; 2026 : n° 2026-01 (relevées le 06/12/2026).
 * Une année hors table rend `null` : reconduire celle d'avant afficherait un
 * plafond faux dès janvier.
 */
export const PASS: Readonly<Record<number, Euros>> = { 2025: euros(47_100), 2026: euros(48_060) };
export const passDe = (annee: number): Euros | null => PASS[annee] ?? null;
