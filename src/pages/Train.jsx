import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
	Check,
	Dumbbell,
	Feather,
	Pause,
	Play,
	RotateCcw,
	Square,
	Timer,
	Trash2,
	Wind
} from 'lucide-react';

import { PageHeader } from '../components/layout/PageHeader';
import {
	Badge,
	Button,
	Card,
	CardBody,
	CardHeader,
	EmptyState,
	Input,
	LoadingScreen,
	Modal
} from '../components/ui';
import { SessionIntensityBadge } from '../components/workouts/MildBadge';
import { WorkoutSummary } from '../components/workouts/WorkoutSummary';
import { useWorkoutAutoAdvance } from '../hooks/useWorkoutAutoAdvance';
import { cn, formatDurationCompact } from '../lib/format';
import { formatTimerDisplay, parseTimerInput, sanitizeTimerInput } from '../lib/timerFormat';
import {
	routinesApi,
	useAbandonSession,
	useActiveSession,
	useCompleteSession,
	useStartSession,
	useSuggestedRoutine
} from '../lib/resources';
import {
	filledSets,
	isExerciseFinished,
	loggedSets,
	selectActiveSessionExercise,
	sessionLoggedTiming,
	sessionSetMarkers
} from '../lib/workoutSession';
import {
	selectCanRevertLastRest,
	selectCanUndoLastSet,
	selectDisplaySeconds,
	selectOpenRestSeconds,
	selectPauseSeconds,
	selectRestRemaining,
	selectResting,
	selectTimerRunning,
	selectWorkSeconds,
	useWorkoutTimerStore
} from '../stores/workoutTimerStore';

function describePrescription(sessionExercise) {
	const { track_mode, planned_sets, planned_reps, planned_hold_seconds, target_load_kg } =
		sessionExercise;
	const volume =
		track_mode === 'hold'
			? `${planned_sets} × ${planned_hold_seconds}s hold`
			: `${planned_sets} × ${planned_reps}`;
	return target_load_kg ? `${volume} @ ${Number(target_load_kg)} kg` : volume;
}

// -----------------------------------------------------------------------------
// Routine picker (sessions must start from a saved routine)
// -----------------------------------------------------------------------------

function RoutinePicker() {
	const navigate = useNavigate();
	const { data, isLoading } = routinesApi.useList({ is_active: true, page_size: 100 });
	const { data: suggested } = useSuggestedRoutine();
	const start = useStartSession();
	const routines = data?.results || [];
	const suggestedId = suggested?.template?.id;
	const restDay = suggested?.reason === 'rest';
	const scheduled = suggested?.reason === 'scheduled';

	if (isLoading) return <LoadingScreen />;

	if (!routines.length) {
		return (
			<EmptyState
				icon={Dumbbell}
				title="No routines yet"
				description="Workouts start from a saved routine so every session has a plan. Build one first."
				action={<Button onClick={() => navigate('/routines')}>Create a routine</Button>}
			/>
		);
	}

	return (
		<div className="space-y-3">
			{restDay && (
				<Card>
					<CardBody className="flex flex-col gap-2 sm:flex-row sm:items-center">
						<div className="min-w-0 flex-1">
							<Badge>Rest day</Badge>
							<p className="text-fg mt-1.5 text-base font-semibold">Scheduled rest</p>
							<p className="text-muted text-xs">
								No routine is assigned today. You can still start one below.
							</p>
						</div>
						<Button variant="ghost" size="sm" onClick={() => navigate('/routines')}>
							Edit split
						</Button>
					</CardBody>
				</Card>
			)}

			{suggested?.template && (
				<Card className="border-primary/40">
					<CardBody className="flex flex-col gap-3 sm:flex-row sm:items-center">
						<div className="min-w-0 flex-1">
							<Badge tone="primary">{scheduled ? 'Today' : 'Up next'}</Badge>
							<p className="text-fg mt-1.5 text-base font-semibold">{suggested.template.name}</p>
							<p className="text-muted text-xs">
								{suggested.template.exercise_count} exercises · {suggested.template.planned_sets}{' '}
								sets · ~{suggested.template.estimated_minutes} min
								{suggested.template.last_performed
									? ` · last done ${suggested.template.last_performed}`
									: ' · never done'}
							</p>
						</div>
						<div className="flex flex-wrap items-center gap-2">
							<Button
								onClick={() => start.mutate({ template: suggested.template.id })}
								loading={start.isPending}
							>
								<Play size={16} />
								Start
							</Button>
							<Button
								variant="secondary"
								onClick={() => start.mutate({ template: suggested.template.id, intensity: 'mild' })}
								loading={start.isPending}
								title="Start Mild — half sets (per-side kept even)"
							>
								<Feather size={16} />
								Start Mild
							</Button>
							<Button
								variant="ghost"
								onClick={() =>
									start.mutate({
										template: suggested.template.id,
										intensity: 'extra_mild'
									})
								}
								loading={start.isPending}
								title="Start Extra Mild — quarter sets (per-side kept even)"
							>
								<Wind size={16} />
								Start Extra Mild
							</Button>
						</div>
					</CardBody>
				</Card>
			)}

			<Card>
				<CardHeader title="All routines" subtitle="Pick what you are training today" />
				<CardBody className="space-y-2">
					{routines.map((routine) => (
						<div
							key={routine.id}
							className="border-line flex items-center gap-3 rounded-md border px-3 py-2.5"
						>
							<div className="min-w-0 flex-1">
								<p className="text-fg truncate text-sm font-medium">{routine.name}</p>
								<p className="text-muted text-xs">
									{routine.exercise_count} exercises · {routine.planned_sets} sets · ~
									{routine.estimated_minutes} min
								</p>
							</div>
							{routine.id === suggestedId && <Badge tone="primary">Suggested</Badge>}
							<div className="flex shrink-0 items-center gap-1.5">
								<Button
									size="sm"
									variant="ghost"
									onClick={() => start.mutate({ template: routine.id })}
									loading={start.isPending}
								>
									Start
								</Button>
								<Button
									size="sm"
									variant="ghost"
									onClick={() => start.mutate({ template: routine.id, intensity: 'mild' })}
									loading={start.isPending}
									title="Start Mild — half sets (per-side kept even)"
								>
									<Feather size={14} />
									Start Mild
								</Button>
								<Button
									size="sm"
									variant="ghost"
									onClick={() => start.mutate({ template: routine.id, intensity: 'extra_mild' })}
									loading={start.isPending}
									title="Start Extra Mild — quarter sets (per-side kept even)"
								>
									<Wind size={14} />
									Start Extra Mild
								</Button>
							</div>
						</div>
					))}
				</CardBody>
			</Card>
		</div>
	);
}

// -----------------------------------------------------------------------------
// Nested timer rings: session sets (outer, primary), exercise sets (middle,
// warning) — one segment per set — and rest (inner, continuous arc)
// -----------------------------------------------------------------------------

const RING_TONE = {
	primary: 'var(--primary)',
	success: 'var(--success)',
	warning: 'var(--warning)',
	danger: 'var(--danger)'
};

function RingArc({ cx, cy, r, stroke, pct, color }) {
	const c = 2 * Math.PI * r;
	const clamped = Math.max(0, Math.min(100, pct));
	return (
		<>
			<circle cx={cx} cy={cy} r={r} fill="none" stroke="var(--surface-2)" strokeWidth={stroke} />
			<circle
				cx={cx}
				cy={cy}
				r={r}
				fill="none"
				strokeWidth={stroke}
				strokeLinecap="round"
				strokeDasharray={c}
				strokeDashoffset={c - (clamped / 100) * c}
				style={{
					stroke: color,
					transition: 'stroke-dashoffset 0.5s linear, stroke 0.35s ease'
				}}
			/>
		</>
	);
}

const SEGMENT_GAP_DEG = 1.25;
const GROUP_GAP_DEG = 2.5;
/** Total degrees we are willing to spend on gaps before thinning them out. */
const MAX_GAP_DEG = 200;

function polarPoint(cx, cy, r, angleDeg) {
	const rad = (angleDeg * Math.PI) / 180;
	return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

/** Clockwise arc between two angles (0° = 3 o'clock; the svg is rotated -90°). */
function arcPath(cx, cy, r, startAngle, endAngle) {
	const start = polarPoint(cx, cy, r, startAngle);
	const end = polarPoint(cx, cy, r, endAngle);
	const largeArc = endAngle - startAngle > 180 ? 1 : 0;
	return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 1 ${end.x} ${end.y}`;
}

/**
 * One arc segment per planned set. Segments carry the same status the old dot
 * row showed: completed, current (halo), skipped (muted danger), upcoming
 * (track only). A wider notch marks the boundary between exercises.
 */
function ChunkedRing({ cx, cy, r, stroke, markers, tone }) {
	const segments = useMemo(() => {
		const count = markers.length;
		if (!count) return [];

		// Round caps extend the visible arc by stroke/2 at each end, so the cap
		// overhang is added to the geometric gap: the *visible* seam stays exactly
		// at SEGMENT_GAP_DEG / GROUP_GAP_DEG, same as the flat-capped version.
		const capDeg = (stroke / 2 / r) * (180 / Math.PI);
		const breaks = markers.filter((marker, i) => i > 0 && marker.groupStart).length;
		const capTotal = 2 * capDeg * count;

		let setGap = SEGMENT_GAP_DEG;
		let groupGap = GROUP_GAP_DEG;
		const gapTotal = count * setGap + breaks * groupGap;
		// Caps plus gaps must leave room for the segments themselves; shrink the
		// visible gaps (never below zero) instead of letting segLen go negative.
		const budget = Math.min(MAX_GAP_DEG, 360 - capTotal - 1.5 * count);
		if (gapTotal > budget) {
			const scale = Math.max(0, budget) / gapTotal;
			setGap *= scale;
			groupGap *= scale;
		}
		setGap += 2 * capDeg;

		// At pathological densities the caps alone can exceed the circle; keep a
		// sliver of arc rather than emitting a backwards path.
		const segLen = Math.max(0.5, (360 - (count * setGap + breaks * groupGap)) / count);

		let cursor = 0;
		return markers.map((marker, i) => {
			const start = cursor + setGap + (i > 0 && marker.groupStart ? groupGap : 0);
			cursor = start + segLen;
			return { key: marker.key, status: marker.status, start, end: cursor };
		});
	}, [markers, r, stroke]);

	if (!segments.length) return null;

	return (
		<g>
			{segments.map((segment) => {
				const d = arcPath(cx, cy, r, segment.start, segment.end);
				const color = segment.status === 'skipped' ? RING_TONE.danger : tone;
				return (
					<g key={segment.key}>
						<path
							d={d}
							fill="none"
							stroke="var(--surface-2)"
							strokeWidth={stroke}
							strokeLinecap="round"
						/>
						{segment.status === 'upcoming' ? null : (
							<path
								d={d}
								fill="none"
								stroke={color}
								strokeWidth={stroke}
								strokeLinecap="round"
								strokeOpacity={segment.status === 'skipped' ? 0.5 : 1}
								style={{ transition: 'stroke 0.35s ease, stroke-opacity 0.35s ease' }}
							/>
						)}
						{segment.status === 'current' ? (
							<path
								d={d}
								fill="none"
								stroke={color}
								strokeWidth={stroke + 3}
								strokeLinecap="round"
								strokeOpacity={0.3}
							/>
						) : null}
					</g>
				);
			})}
		</g>
	);
}

function TimerRings({
	sessionExercise,
	exercises,
	currentExerciseId,
	currentSetIndex,
	totals,
	restPct,
	restTone,
	size = 300,
	stroke = 8,
	children
}) {
	const markers = useMemo(
		() => sessionSetMarkers(exercises || [], { currentExerciseId, currentSetIndex }),
		[exercises, currentExerciseId, currentSetIndex]
	);
	const ringExerciseId = currentExerciseId ?? sessionExercise?.id;
	// The middle (exercise) ring follows the timer cursor, so during a rest it
	// already shows the upcoming exercise — matching the header.
	const exerciseMarkers = useMemo(
		() => markers.filter((marker) => marker.exerciseId === ringExerciseId),
		[markers, ringExerciseId]
	);
	const setsDone = exerciseMarkers.filter((marker) => marker.status === 'completed').length;
	const setsGoal = exerciseMarkers.length;

	// Rings sit 1.5px apart: tight enough to read as one band, wide enough that the
	// current-set halo (stroke + 3) stops exactly at the neighbouring ring's edge.
	const gap = 1.5;
	const cx = size / 2;
	const outerR = (size - stroke) / 2;
	const middleR = outerR - stroke - gap;
	const innerR = middleR - stroke - gap;

	return (
		<div
			className="relative inline-flex items-center justify-center"
			style={{ width: size, height: size }}
		>
			<svg
				width={size}
				height={size}
				className="-rotate-90"
				aria-label={`Session ${totals.done}/${totals.planned}, sets ${setsDone}/${setsGoal}${
					restPct > 0 ? `, rest ${Math.round(restPct)}%` : ''
				}`}
			>
				<ChunkedRing
					cx={cx}
					cy={cx}
					r={outerR}
					stroke={stroke}
					markers={markers}
					tone={RING_TONE.primary}
				/>
				<ChunkedRing
					cx={cx}
					cy={cx}
					r={middleR}
					stroke={stroke}
					markers={exerciseMarkers}
					tone={RING_TONE.warning}
				/>
				<RingArc
					cx={cx}
					cy={cx}
					r={innerR}
					stroke={stroke}
					pct={restPct}
					color={RING_TONE[restTone] || RING_TONE.primary}
				/>
			</svg>
			<div className="absolute inset-0 flex items-center justify-center">{children}</div>
		</div>
	);
}

// -----------------------------------------------------------------------------
// Session totals under the set rings
// -----------------------------------------------------------------------------

function SessionTimingTotals({ session }) {
	const logged = useMemo(() => sessionLoggedTiming(session), [session]);
	const openWork = useWorkoutTimerStore(selectWorkSeconds);
	const openRest = useWorkoutTimerStore(selectOpenRestSeconds);
	const pauseSeconds = useWorkoutTimerStore(selectPauseSeconds);
	const workoutSeconds = logged.workSeconds + openWork;
	const restSeconds = logged.restSeconds + openRest;
	const elapsedSeconds = workoutSeconds + restSeconds + pauseSeconds;

	const rows = [
		{ label: 'Elapsed', value: elapsedSeconds },
		{ label: 'Workout', value: workoutSeconds },
		{ label: 'Rest', value: restSeconds }
	];

	return (
		<div className="grid grid-cols-3 gap-2 text-center">
			{rows.map((row) => (
				<div key={row.label} className="min-w-0">
					<p className="text-muted text-[11px] font-medium tracking-wide uppercase">{row.label}</p>
					<p className="text-fg mt-0.5 font-mono text-sm font-semibold tabular-nums sm:text-base">
						{formatDurationCompact(row.value)}
					</p>
				</div>
			))}
		</div>
	);
}

// -----------------------------------------------------------------------------
// RPE icon-only selector (adapted from boilerplate TimerButton IconChoice:
// a role=group grid of aria-pressed toggle buttons, primary when selected,
// muted otherwise — here each option is just its number, icon-only style,
// laid out 5 across × 2 down over RPE 1–10).
// Re-tapping the selected value clears it to blank ('').
// -----------------------------------------------------------------------------

const RPE_OPTIONS_1_TO_10 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

function RpeIconSelect({
	label,
	value,
	options,
	onChange,
	labelClassName = 'text-fg text-sm font-medium',
	buttonClassName = 'h-9 text-sm'
}) {
	return (
		<div className="space-y-1.5">
			<span className={`block ${labelClassName}`}>{label}</span>
			<div
				className="bg-surface-2 grid grid-cols-5 gap-1 rounded-md p-1"
				role="group"
				aria-label={label}
			>
				{options.map((n) => {
					const selected = String(value) === String(n);
					return (
						<button
							key={n}
							type="button"
							aria-label={`RPE ${n}`}
							aria-pressed={selected}
							title={`RPE ${n}`}
							onClick={() => onChange(selected ? '' : String(n))}
							className={cn(
								'inline-flex min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-1 rounded-sm px-1 py-1 transition-colors duration-150',
								'focus-visible:outline-primary focus-visible:outline-2 focus-visible:outline-offset-2',
								buttonClassName,
								selected ? 'bg-primary/15 text-primary' : 'text-muted hover:text-fg'
							)}
						>
							<span className="max-w-full truncate font-medium tracking-wide tabular-nums">
								{n}
							</span>
						</button>
					);
				})}
			</div>
		</div>
	);
}

// -----------------------------------------------------------------------------
// The set timer
// -----------------------------------------------------------------------------

function SetTimer({ session, sessionExercise, totals, onSetLogged }) {
	const { finishSet, undoLastSet, logging, undoing } = useWorkoutAutoAdvance();
	const timer = useWorkoutTimerStore();
	const displaySeconds = useWorkoutTimerStore(selectDisplaySeconds);
	const restRemaining = useWorkoutTimerStore(selectRestRemaining);
	const resting = useWorkoutTimerStore(selectResting);
	const clockRunning = useWorkoutTimerStore(selectTimerRunning);
	const undoAvailable = useWorkoutTimerStore(selectCanUndoLastSet);
	const revertAvailable = useWorkoutTimerStore(selectCanRevertLastRest);
	const [undoOpen, setUndoOpen] = useState(false);
	const [revertOpen, setRevertOpen] = useState(false);
	const [editingTime, setEditingTime] = useState(false);
	const [timeDraft, setTimeDraft] = useState('');
	const alarmActive = timer.alarmActive;
	const working = timer.phase === 'work';
	const restPaused = resting && timer.restPausedRemaining != null;
	const restOrAlarm = resting || alarmActive;
	const restTotal =
		timer.restEndAt != null && timer.restStartedAt != null
			? (timer.restEndAt - timer.restStartedAt) / 1000
			: restPaused
				? Math.max(restRemaining, 1)
				: 0;
	const restPct = restTotal > 0 ? (restRemaining / restTotal) * 100 : 0;
	const ringTone = alarmActive ? 'danger' : resting ? 'success' : 'primary';

	// Re-render while work, rest countdown, post-alarm wait, or pause is open.
	const ticking =
		timer.running ||
		timer.restEndAt != null ||
		timer.restStartedAt != null ||
		(timer.phase === 'work' && !timer.running && timer.pauseStartedAt != null);
	useEffect(() => {
		if (!ticking) return undefined;
		const id = window.setInterval(() => useWorkoutTimerStore.setState({}), 500);
		return () => window.clearInterval(id);
	}, [ticking]);

	const headerExercise =
		timer.phase === 'rest_exercise' && timer.pendingNextExercise
			? timer.pendingNextExercise
			: sessionExercise;
	const hintExercise =
		(timer.phase === 'rest_exercise' && timer.pendingNextExercise
			? session?.exercises?.find((row) => row.id === timer.pendingNextExercise.id)
			: sessionExercise) || sessionExercise;

	const exercises = useMemo(() => session?.exercises || [], [session]);

	const activeExerciseId =
		timer.phase === 'rest_exercise' && timer.pendingNextExercise
			? timer.pendingNextExercise.id
			: sessionExercise.id;
	const activeSetIndex =
		timer.phase === 'rest_exercise' && timer.pendingNextExercise
			? timer.pendingNextSetIndex || 1
			: timer.setIndex;

	const submitSet = async ({ skipped = false } = {}) => {
		await finishSet({ skipped });
		onSetLogged?.();
	};

	const confirmUndo = () => {
		undoLastSet();
		setUndoOpen(false);
	};

	const confirmRevert = () => {
		useWorkoutTimerStore.getState().revertLastRest();
		setRevertOpen(false);
	};

	const beginTimeEdit = () => {
		if (!clockRunning || editingTime || undoing || logging) return;
		setTimeDraft(formatTimerDisplay(displaySeconds));
		setEditingTime(true);
	};

	const cancelTimeEdit = () => {
		setEditingTime(false);
		setTimeDraft('');
	};

	const commitTimeEdit = () => {
		if (!editingTime) return;
		const seconds = parseTimerInput(timeDraft);
		useWorkoutTimerStore.getState().overrideRunningTimer(seconds);
		setEditingTime(false);
		setTimeDraft('');
	};

	// Space toggles Start set / Stop set (ignored while typing in fields).
	useEffect(() => {
		const onKeyDown = (event) => {
			if (
				event.code !== 'Space' ||
				event.repeat ||
				event.metaKey ||
				event.ctrlKey ||
				event.altKey
			) {
				return;
			}
			const target = event.target;
			const tag = target?.tagName;
			if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
				return;
			}
			event.preventDefault();
			if (logging || undoing) return;
			if (useWorkoutTimerStore.getState().phase === 'work') {
				void finishSet({ skipped: false }).then(() => onSetLogged?.());
			} else {
				useWorkoutTimerStore.getState().startSet();
			}
		};
		window.addEventListener('keydown', onKeyDown);
		return () => window.removeEventListener('keydown', onKeyDown);
	}, [logging, undoing, finishSet, onSetLogged]);

	return (
		<>
			<Card className="relative">
				{/* Compact Load / RPE / Skip — overlay on the whole card; out of flow. */}
				<div className="[&_label]:text-muted absolute top-5 right-5 z-10 flex w-36 flex-col gap-1.5 [&_label]:text-[10px] [&_label]:font-medium">
					<Input
						label="Load"
						type="number"
						step="0.5"
						min="0"
						max="500"
						value={timer.loadInput}
						onChange={(e) => timer.setLoadInput(e.target.value)}
						placeholder={timer.targetLoad || 'BW'}
						className="px-2 py-1.5 text-xs"
					/>
					<RpeIconSelect
						label="RPE"
						labelClassName="text-muted text-[10px] font-medium"
						value={timer.rpeInput}
						options={RPE_OPTIONS_1_TO_10}
						onChange={(v) => timer.setRpeInput(v)}
						buttonClassName="h-7 text-[11px]"
					/>
					<Button
						variant="ghost"
						size="sm"
						className="h-8 w-full justify-center text-xs"
						onClick={() => submitSet({ skipped: true })}
						loading={logging}
						disabled={restOrAlarm || undoing}
					>
						Skip
					</Button>
				</div>
				<CardHeader
					title={headerExercise.exercise_name}
					subtitle={
						timer.phase === 'rest_exercise'
							? `Up next · ${describePrescription(headerExercise)}`
							: `Set ${timer.setIndex} of ${sessionExercise.planned_sets} · ${describePrescription(sessionExercise)}`
					}
				/>
				<CardBody className="space-y-4">
					{hintExercise?.progression?.suggestion && (
						<p className="text-muted text-center text-xs">{hintExercise.progression.suggestion}</p>
					)}
					<div className="flex flex-col items-center gap-3">
						<TimerRings
							sessionExercise={sessionExercise}
							exercises={exercises}
							currentExerciseId={activeExerciseId}
							currentSetIndex={activeSetIndex}
							totals={totals}
							restPct={restPct}
							restTone={ringTone}
						>
							{editingTime ? (
								<input
									autoFocus
									aria-label="Override timer"
									value={timeDraft}
									onChange={(e) => setTimeDraft(sanitizeTimerInput(e.target.value))}
									onBlur={commitTimeEdit}
									onKeyDown={(e) => {
										if (e.key === 'Enter') {
											e.preventDefault();
											commitTimeEdit();
										}
										if (e.key === 'Escape') {
											e.preventDefault();
											cancelTimeEdit();
										}
									}}
									className="text-fg border-line bg-surface-2 focus:border-primary w-[7.5rem] rounded-md border px-2 py-1 text-center font-mono text-3xl font-semibold tabular-nums outline-none sm:w-40 sm:text-4xl"
								/>
							) : (
								<button
									type="button"
									onClick={beginTimeEdit}
									disabled={!clockRunning || undoing || logging}
									title={clockRunning ? 'Click to override timer' : undefined}
									className={cn(
										'font-mono text-5xl font-semibold tabular-nums transition-colors duration-300 sm:text-6xl',
										clockRunning && 'cursor-pointer hover:opacity-80',
										!clockRunning && 'cursor-default',
										alarmActive && 'text-danger animate-pulse',
										!alarmActive && resting && 'text-success',
										!alarmActive && !resting && timer.running && 'text-primary',
										!alarmActive && !resting && !timer.running && 'text-fg'
									)}
								>
									{formatTimerDisplay(displaySeconds)}
								</button>
							)}
						</TimerRings>
						<SessionTimingTotals session={session} />
					</div>

					<div className="space-y-2">
						<div className="relative h-10">
							<AnimatePresence initial={false}>
								{working ? (
									<motion.div
										key="stop"
										className="absolute inset-0"
										initial={{ opacity: 0, y: 8 }}
										animate={{ opacity: 1, y: 0 }}
										exit={{ opacity: 0, y: -8 }}
										transition={{ duration: 0.2, ease: 'easeOut' }}
									>
										<Button
											variant="primary"
											onClick={() => submitSet()}
											loading={logging}
											disabled={!working || undoing}
											className="h-10 w-full justify-center"
										>
											<Square size={16} />
											Stop set
										</Button>
									</motion.div>
								) : (
									<motion.div
										key="start"
										className="absolute inset-0"
										initial={{ opacity: 0, y: 8 }}
										animate={{ opacity: 1, y: 0 }}
										exit={{ opacity: 0, y: -8 }}
										transition={{ duration: 0.2, ease: 'easeOut' }}
									>
										<Button
											onClick={timer.startSet}
											disabled={working || undoing}
											className={cn('h-10 w-full justify-center', alarmActive && 'animate-pulse')}
										>
											<Play size={16} />
											Start set
										</Button>
									</motion.div>
								)}
							</AnimatePresence>
						</div>
						<div className="relative h-10">
							<AnimatePresence initial={false}>
								{(working && !timer.running) || restPaused ? (
									<motion.div
										key="resume"
										className="absolute inset-0"
										initial={{ opacity: 0, y: 8 }}
										animate={{ opacity: 1, y: 0 }}
										exit={{ opacity: 0, y: -8 }}
										transition={{ duration: 0.2, ease: 'easeOut' }}
									>
										<Button
											variant="secondary"
											onClick={() =>
												restPaused
													? useWorkoutTimerStore.getState().resumePausedRest()
													: timer.startSet()
											}
											className="h-10 w-full justify-center"
										>
											<Play size={16} />
											Resume
										</Button>
									</motion.div>
								) : (
									<motion.div
										key="pause"
										className="absolute inset-0"
										initial={{ opacity: 0, y: 8 }}
										animate={{ opacity: 1, y: 0 }}
										exit={{ opacity: 0, y: -8 }}
										transition={{ duration: 0.2, ease: 'easeOut' }}
									>
										<Button
											variant="secondary"
											onClick={timer.pauseSet}
											disabled={!working || !timer.running || undoing}
											className="h-10 w-full justify-center"
										>
											<Pause size={16} />
											Pause
										</Button>
									</motion.div>
								)}
							</AnimatePresence>
						</div>
						<div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
							<Button
								variant="ghost"
								onClick={() => setUndoOpen(true)}
								disabled={!undoAvailable || logging}
								className="h-10 w-full justify-center"
							>
								<RotateCcw size={16} />
								Undo last set
							</Button>
							<Button
								variant="ghost"
								onClick={() => setRevertOpen(true)}
								disabled={!revertAvailable || logging}
								className="h-10 w-full justify-center"
							>
								<RotateCcw size={16} />
								Undo last rest
							</Button>
						</div>
					</div>
				</CardBody>
			</Card>

			<Modal
				open={undoOpen}
				onClose={() => setUndoOpen(false)}
				title="Undo last set?"
				size="sm"
				footer={
					<>
						<Button variant="ghost" onClick={() => setUndoOpen(false)} disabled={undoing}>
							Keep rest
						</Button>
						<Button onClick={confirmUndo} loading={undoing}>
							Undo last set
						</Button>
					</>
				}
			>
				<p className="text-muted text-sm">
					Restarts that set at 00:00 with the same load and RPE. The logged set stays until you Stop
					again (which overwrites it). Rest time since stopping is discarded.
				</p>
			</Modal>

			<Modal
				open={revertOpen}
				onClose={() => setRevertOpen(false)}
				title="Undo last rest?"
				size="sm"
				footer={
					<>
						<Button variant="ghost" onClick={() => setRevertOpen(false)}>
							Keep going
						</Button>
						<Button onClick={confirmRevert}>Undo last rest</Button>
					</>
				}
			>
				<p className="text-muted text-sm">
					Discards this set&apos;s unlogged work time, reps, and pause, and restarts the last rest
					from the beginning. Sets you already logged stay saved.
				</p>
			</Modal>
		</>
	);
}

// -----------------------------------------------------------------------------
// Page
// -----------------------------------------------------------------------------

export default function TrainPage() {
	const { data, isLoading, refetch } = useActiveSession();
	const complete = useCompleteSession();
	const abandon = useAbandonSession();
	const [finishOpen, setFinishOpen] = useState(false);
	const [effort, setEffort] = useState('7');
	const [notes, setNotes] = useState('');
	const [summarySession, setSummarySession] = useState(null);

	const session = data?.session || null;
	const attachSession = useWorkoutTimerStore((s) => s.attachSession);
	const clearSession = useWorkoutTimerStore((s) => s.clearSession);
	const loadSet = useWorkoutTimerStore((s) => s.loadSet);
	const storedSessionId = useWorkoutTimerStore((s) => s.sessionId);
	const storedExerciseId = useWorkoutTimerStore((s) => s.sessionExerciseId);
	const storedPhase = useWorkoutTimerStore((s) => s.phase);
	const workoutComplete = useWorkoutTimerStore((s) => Boolean(s.workoutComplete));

	useEffect(() => {
		if (session) attachSession({ id: session.id, name: session.template_name });
		else if (storedSessionId != null) clearSession();
	}, [session, attachSession, clearSession, storedSessionId]);

	const exercises = useMemo(() => session?.exercises || [], [session]);

	const current = useMemo(
		() =>
			selectActiveSessionExercise(exercises, {
				sessionExerciseId: storedExerciseId,
				phase: storedPhase,
				workoutComplete
			}),
		[exercises, storedExerciseId, storedPhase, workoutComplete]
	);

	useEffect(() => {
		if (workoutComplete) setFinishOpen(true);
	}, [workoutComplete]);

	// Keep the timer's prescription in sync with the server's view of progress.
	// Do not clobber an in-progress set or rest countdown, or invent a set past the plan.
	useEffect(() => {
		if (!current || workoutComplete || isExerciseFinished(current)) return;
		const store = useWorkoutTimerStore.getState();
		if (store.phase !== 'idle') return;
		const nextIndex = filledSets(current) + 1;
		if (nextIndex > current.planned_sets) return;
		const sameSet = store.sessionExerciseId === current.id && store.setIndex === nextIndex;
		if (!sameSet) loadSet(current, nextIndex);
	}, [current, storedExerciseId, loadSet, workoutComplete]);

	const totals = useMemo(() => {
		const planned = exercises.reduce((sum, e) => (e.skipped ? sum : sum + e.planned_sets), 0);
		const done = exercises.reduce((sum, e) => sum + loggedSets(e), 0);
		return { planned, done };
	}, [exercises]);

	if (isLoading) return <LoadingScreen />;

	if (summarySession) {
		return <WorkoutSummary session={summarySession} onDone={() => setSummarySession(null)} />;
	}

	if (!session) {
		return (
			<div>
				<PageHeader
					title="Workout"
					icon={Timer}
					description="Start from a routine, then time every set. Rest waits for Start set."
				/>
				<RoutinePicker />
			</div>
		);
	}

	const finish = async () => {
		const completed = await complete.mutateAsync({
			sessionId: session.id,
			perceived_effort: effort === '' ? null : Number(effort),
			notes
		});
		clearSession();
		setFinishOpen(false);
		setNotes('');
		setEffort('7');
		setSummarySession(completed);
	};

	const discard = async () => {
		await abandon.mutateAsync(session.id);
		clearSession();
		refetch();
	};

	return (
		<div>
			<PageHeader
				title={
					<span className="inline-flex items-center gap-2">
						{session.template_name || 'Workout'}
						<SessionIntensityBadge intensity={session.intensity} />
					</span>
				}
				icon={Timer}
				description={`${totals.done} of ${totals.planned} planned sets logged`}
				actions={
					<>
						<Button variant="ghost" onClick={discard} loading={abandon.isPending}>
							<Trash2 size={16} />
							Discard
						</Button>
						<Button onClick={() => setFinishOpen(true)}>
							<Check size={16} />
							Finish
						</Button>
					</>
				}
			/>

			<div className="space-y-4">
				{current ? (
					<SetTimer
						session={session}
						sessionExercise={current}
						totals={totals}
						onSetLogged={refetch}
					/>
				) : (
					<EmptyState
						icon={Check}
						title="Every set is logged"
						description="Finish the workout to save it and update your streak."
						action={<Button onClick={() => setFinishOpen(true)}>Finish workout</Button>}
					/>
				)}
			</div>

			<Modal
				open={finishOpen}
				onClose={() => setFinishOpen(false)}
				title="Finish workout"
				size="sm"
				footer={
					<>
						<Button variant="ghost" onClick={() => setFinishOpen(false)}>
							Keep going
						</Button>
						<Button onClick={finish} loading={complete.isPending}>
							Save workout
						</Button>
					</>
				}
			>
				<div className="space-y-3">
					<p className="text-muted text-sm">
						{totals.done} sets logged. Calories and volume are calculated when you save.
					</p>
					<RpeIconSelect
						label="How hard was it? (RPE)"
						value={effort}
						options={RPE_OPTIONS_1_TO_10}
						onChange={setEffort}
						buttonClassName="h-9 text-sm"
					/>
					<p className="text-muted text-xs">Tap the selected number again to skip.</p>
					<Input
						label="Notes"
						value={notes}
						onChange={(e) => setNotes(e.target.value)}
						placeholder="Optional"
					/>
				</div>
			</Modal>
		</div>
	);
}
