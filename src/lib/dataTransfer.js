/**
 * Settings backup helpers (pure): assemble/parse the JSON backup that the
 * workout-session and weight-entry import endpoints accept, and flatten the
 * same payloads to CSV for spreadsheet use. CSV is export-only; re-import
 * uses the JSON backup so nested exercises/sets round-trip faithfully.
 */

export const BACKUP_FORMAT = 'mov-backup';
export const BACKUP_VERSION = 1;

/** Wrap the training + weight export payloads into one backup document. */
export function buildBackup(training, weight, exportedAt = new Date().toISOString()) {
	return {
		format: BACKUP_FORMAT,
		version: BACKUP_VERSION,
		exported_at: exportedAt,
		training: training || null,
		weight: weight || null
	};
}

/**
 * Parse a backup file's JSON text into the payloads the import endpoints take:
 * `{ sessions, entries }` (either may be null when the file has no such section).
 * Accepts the combined mov-backup wrapper or a bare training/weight export.
 */
export function parseBackup(text) {
	let parsed;
	try {
		parsed = JSON.parse(text);
	} catch {
		throw new Error('That file is not valid JSON.');
	}
	if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
		throw new Error('That file is not a Mov backup.');
	}
	const training = parsed.training ?? ('sessions' in parsed ? parsed : null);
	const weight = parsed.weight ?? ('entries' in parsed ? parsed : null);
	const sessions = training?.sessions ?? null;
	const entries = weight?.entries ?? null;
	if (sessions != null && !Array.isArray(sessions)) {
		throw new Error('Backup training section is malformed.');
	}
	if (entries != null && !Array.isArray(entries)) {
		throw new Error('Backup weight section is malformed.');
	}
	if (sessions == null && entries == null) {
		throw new Error('No training or weight logs found in that file.');
	}
	return { sessions, entries };
}

export function csvEscape(value) {
	if (value == null) return '';
	const text = String(value);
	return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function toCsv(headers, rows) {
	const lines = [headers.join(',')];
	for (const row of rows) lines.push(headers.map((h) => csvEscape(row[h])).join(','));
	return `${lines.join('\n')}\n`;
}

function setTotals(session) {
	let sets = 0;
	let reps = 0;
	let volumeKg = 0;
	let workSeconds = 0;
	let restSeconds = 0;
	for (const exercise of session.exercises || []) {
		for (const set of exercise.sets || []) {
			if (set.skipped) continue;
			sets += 1;
			reps += Number(set.reps) || 0;
			workSeconds += Number(set.work_seconds) || 0;
			restSeconds += Number(set.rest_seconds) || 0;
			if (set.load_kg != null) {
				volumeKg += Number(set.load_kg) * (Number(set.reps) || 0) * (exercise.per_side ? 2 : 1);
			}
		}
	}
	return { sets, reps, volumeKg: Math.round(volumeKg * 100) / 100, workSeconds, restSeconds };
}

/** One row per session, with totals recomputed from its sets. */
export function sessionsToCsv(sessions) {
	const rows = (sessions || []).map((session) => {
		const totals = setTotals(session);
		return {
			date: session.date,
			started_at: session.started_at,
			ended_at: session.ended_at,
			status: session.status,
			template_name: session.template_name,
			perceived_effort: session.perceived_effort,
			intensity: session.intensity,
			body_weight_kg: session.body_weight_kg,
			notes: session.notes,
			exercise_count: (session.exercises || []).length,
			set_count: totals.sets,
			total_reps: totals.reps,
			total_volume_kg: totals.volumeKg,
			work_seconds: totals.workSeconds,
			rest_seconds: totals.restSeconds
		};
	});
	return toCsv(
		[
			'date',
			'started_at',
			'ended_at',
			'status',
			'template_name',
			'perceived_effort',
			'intensity',
			'body_weight_kg',
			'notes',
			'exercise_count',
			'set_count',
			'total_reps',
			'total_volume_kg',
			'work_seconds',
			'rest_seconds'
		],
		rows
	);
}

/** One row per logged set, joined to its session and exercise. */
export function setsToCsv(sessions) {
	const rows = [];
	for (const session of sessions || []) {
		for (const exercise of session.exercises || []) {
			for (const set of exercise.sets || []) {
				rows.push({
					date: session.date,
					started_at: session.started_at,
					template_name: session.template_name,
					exercise_name: exercise.exercise_name,
					exercise_order: exercise.order,
					set_index: set.index,
					reps: set.reps,
					hold_seconds: set.hold_seconds,
					load_kg: set.load_kg,
					work_seconds: set.work_seconds,
					rest_seconds: set.rest_seconds,
					rpe: set.rpe,
					skipped: set.skipped ? 'true' : 'false',
					notes: set.notes
				});
			}
		}
	}
	return toCsv(
		[
			'date',
			'started_at',
			'template_name',
			'exercise_name',
			'exercise_order',
			'set_index',
			'reps',
			'hold_seconds',
			'load_kg',
			'work_seconds',
			'rest_seconds',
			'rpe',
			'skipped',
			'notes'
		],
		rows
	);
}

/** One row per weigh-in (canonical kg, as stored). */
export function weightEntriesToCsv(entries) {
	const rows = (entries || []).map((entry) => ({
		date: entry.date,
		time: entry.time,
		weight_kg: entry.weight_kg
	}));
	return toCsv(['date', 'time', 'weight_kg'], rows);
}
