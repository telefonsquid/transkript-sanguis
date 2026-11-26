import { persistPrefs, prefs } from './prefs.svelte';
import { db, persistDb } from './profiles.svelte';
import { persist, settings } from './state.svelte';

/** Saves settings, preferences and profiles on every change | call once while the root layout mounts */
export function persistAll() {
	// Every field read here becomes a dependency
	$effect(() => {
		$state.snapshot(settings);
		persist();
	});
	$effect(() => {
		$state.snapshot(prefs);
		persistPrefs();
	});
	$effect(() => {
		$state.snapshot(db);
		persistDb();
	});
}
