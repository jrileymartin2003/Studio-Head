'use client';
// One place to register GSAP plugins so every component shares the same instance.
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { useGSAP } from '@gsap/react';

if (typeof window !== 'undefined') gsap.registerPlugin(ScrollTrigger, SplitText, useGSAP);

/** The house ease from DESIGN.md, cubic-bezier(.23,1,.32,1), as a GSAP ease. */
export const EASE = 'expo.out';
export const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export { gsap, ScrollTrigger, SplitText, useGSAP };
