import { describe, expect, it } from 'vitest';

import {
	buildBackup,
	csvEscape,
	parseBackup,
	sessionsToCsv,
	setsToCsv,
	weightEntriesToCsv
} from './dataTransfer';

const SESSIONS = [
	{
		date: '2026-11-01',
		started_at: '2026-11-01T08:00:00Z',
		ended_at: '2026-11-01T09:00:00Z',
		status: 'completed',
		template_name: 'Push, "A"',
		perceived_effort: 8,
		intensity: 'full',
		body_weight_kg: 80.5,
		notes: 'felt strong',
		exercises: [
			{
				exercise_name: 'Bench',
				order: 0,
				per_side: false,
				sets: [
					{ index: 1, reps: 10, load_kg: 60, work_seconds: 40, rest_seconds: 90, rpe: 7 },
					{ index: 2, reps: 8, load_kg: 60, work_seconds: 35, rest_seconds: 0, rpe: 9 },
					{ index: 3, reps: 0, load_kg: null, work_seconds: 0, rest_seconds: 0, skipped: true }
				]
			}
		]
	}
];
const ENTRIES = [{ date: '2026-11-01', time: '07:30:00', weight_kg: 80.5 }];

describe('csvEscape', () => {
	it('quotes values containing commas, quotes, or newlines', () => {
		expect(csvEscape('a,b')).toBe('"a,b"');
		expect(csvEscape('say "hi"')).toBe('"say ""hi"""');
		expect(csvEscape('line1\nline2')).toBe('"line1\nline2"');
		expect(csvEscape('plain')).toBe('plain');
		expect(csvEscape(null)).toBe('');
		expect(csvEscape(12)).toBe('12');
	});
});

describe('parseBackup', () => {
	it('reads the combined wrapper', () => {
		const text = JSON.stringify(
			buildBackup({ sessions: SESSIONS }, { entries: ENTRIES }, '2026-11-02T00:00:00Z')
		);
		expect(parseBackup(text)).toEqual({ sessions: SESSIONS, entries: ENTRIES });
	});

	it('reads a bare training export', () => {
		expect(parseBackup(JSON.stringify({ sessions: SESSIONS }))).toEqual({
			sessions: SESSIONS,
			entries: null
		});
	});

	it('throws on invalid JSON and on files without logs', () => {
		expect(() => parseBackup('nope')).toThrow(/not valid JSON/);
		expect(() => parseBackup('{"hello":1}')).toThrow(/No training or weight logs/);
		expect(() => parseBackup(JSON.stringify({ sessions: 'x' }))).toThrow(/malformed/);
	});
});

describe('CSV builders', () => {
	it('sessions CSV recomputes totals and escapes the template name', () => {
		const csv = sessionsToCsv(SESSIONS);
		expect(csv.split('\n')[0]).toContain('total_volume_kg');
		expect(csv).toContain('"Push, ""A"""');
		// 2 counted sets (skipped excluded): 10*60 + 8*60 = 1080 kg.
		expect(csv).toContain(',2,18,1080,75,90');
	});

	it('sets CSV emits one row per set including skipped', () => {
		const lines = setsToCsv(SESSIONS).trim().split('\n');
		expect(lines).toHaveLength(4);
		expect(lines[1]).toContain('Bench');
		expect(lines[3]).toContain('true');
	});

	it('weight CSV is one row per entry', () => {
		expect(weightEntriesToCsv(ENTRIES)).toBe('date,time,weight_kg\n2026-11-01,07:30:00,80.5\n');
	});
});
