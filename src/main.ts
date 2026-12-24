import { Notice, Plugin, TFile, TFolder, WorkspaceLeaf } from 'obsidian';
import { PMAuditSidebarView, PM_DATES_UPDATE_AUDIT_VIEW } from './audit_view';
import ProjectPhaseFactory, { ProjectPhase, end_to_start_dep } from './phase';

import type { CachedMetadata, FrontMatterCache } from 'obsidian';

declare module 'obsidian' {
	interface MetadataCache {
		getCachedFiles(): string[];
	}
}

import dayjs, { Dayjs } from 'dayjs';
import minMax from 'dayjs/plugin/minMax';
import dayjsBusinessDays from 'dayjs-business-days2';

dayjs.extend(minMax);
dayjs.extend(dayjsBusinessDays);
dayjs.setHolidayFormat(`YYYY-MM-DD`);

interface audit_result {
	change_entity: string;
	current_value: string;
	updated_value: string;
}

interface ProjectFrontMatter {
	start_date: string | undefined;
	end_date: string | undefined;
	duration_wd: number | undefined;
	duration_total?: number | undefined;
}

export interface updated_frontmatter {
	start_date: Dayjs;
	end_date: Dayjs;
	duration_wd: number;
	duration_total: number;
}

export default class ProjectDatesUpdate extends Plugin {
	private required_properties: string[] = [
		'start_date',
		'end_date',
		'duration_wd',
		'end_to_start',
		'tags',
	];
	private calendar_folder_path: string = 'CALENDARS';
	holiday_dates: Set<Dayjs> = new Set();
	personal_calendar_dates: Map<string, Set<Dayjs>> = new Map();
	working_days: number[] = [1, 2, 3, 4, 5]; // Sunday = 0
	tag_filter = 'project_phase';

	public dates_audit_results: Map<string, Array<audit_result>> = new Map();
	public dag_audit_results: Array<string> = [];
	public dag_lock: boolean = true;

	snapshots: Map<string, ProjectPhase> = new Map();
	dependency_graph: Map<string, string[]> = new Map();
	dependents_graph: Map<string, string[]> = new Map();

	private updateQueue = new AsyncQueue();
	private ProjectPhaseFactory: ProjectPhaseFactory = new ProjectPhaseFactory(
		this.app.metadataCache,
		this.tag_filter,
	);

	async onload() {
		//await this.loadSettings();

		this.app.workspace.onLayoutReady(async () => {
			this.generate_snapshots();
			this.build_dependency_graph();
			this.build_dependents_graph();
			this.run_dag_test();
			await this.load_calendar();
			this.run_audit();
			this.refresh_sidebar();
		});

		this.registerEvent(
			this.app.metadataCache.on(
				'changed',
				(file: TFile, _data: string, cache: CachedMetadata) => {
					this.onchange_handler(file, cache).catch((e) => {
						console.error(
							'Error while running update onchange operations for file:',
							file.path,
						);
						console.error('Error: ', e);
					});
				},
			),
		);

		this.registerEvent(
			this.app.vault.on('rename', (file, oldPath) => {
				if (file instanceof TFile) {
					this.onrename_handler(file, oldPath);
				}
			}),
		);

		this.registerEvent(
			this.app.metadataCache.on('deleted', (file, _) => {
				if (file instanceof TFile) {
					this.ondelete_handler(file);
				}
			}),
		);

		this.registerView(
			PM_DATES_UPDATE_AUDIT_VIEW,
			(leaf) => new PMAuditSidebarView(leaf, this),
		);

		this.addRibbonIcon('dice', 'Open dates audit', () => {
			this.activateView().catch((error) => {
				console.error('Error while activating the sidebar');
				console.error(error);
			});
		});
	}

	onunload() {}

	// async loadSettings() {
	// 	this.settings = Object.assign(
	// 		{},
	// 		DEFAULT_SETTINGS,
	// 		(await this.loadData()) as Partial<MyPluginSettings>,
	// 	);
	// }

	async saveSettings() {
		await this.saveData(this.settings);
	}

	async activateView() {
		const { workspace } = this.app;

		let leaf: WorkspaceLeaf | null = null;
		const leaves = workspace.getLeavesOfType(PM_DATES_UPDATE_AUDIT_VIEW);

		if (leaves.length > 0) {
			leaf = leaves[0] ?? null;
		} else {
			leaf = workspace.getRightLeaf(false);
			if (!leaf) {
				console.error('Failed to get leaf view state');
				return;
			}
			await leaf.setViewState({
				type: PM_DATES_UPDATE_AUDIT_VIEW,
				active: true,
			});
		}

		if (!leaf) {
			console.error('Failed to get leaf view state');
			return;
		}
		workspace.revealLeaf(leaf).catch((error) => {
			console.error('Error while opening leaf');
			console.error(error);
		});
	}

	/**
	 * Handles file change events and triggers updates for dependent files.
	 *
	 * Processes frontmatter changes, updates dependency graphs when needed,
	 * and enqueues updates for all affected dependent files in topological order.
	 *
	 * @param file - The changed file metadata
	 * @param cache - The cached metadata of the changed file
	 */
	private async onchange_handler(
		file: TFile,
		cache: CachedMetadata,
	): Promise<void> {
		console.debug('Change triggered on file: ', file.path);

		if (!this.validate_file(file.path, cache)) {
			const has_snapshot = this.snapshots.get(file.path);
			if (has_snapshot) {
				this.snapshots.delete(file.path);
				this.build_dependency_graph();
				this.build_dependents_graph();
			}
			return;
		}

		const current_project_phase_snapshot: ProjectPhase | null =
			this.snapshots.get(file.path) ?? null;

		try {
			const updated_project_phase_snapshot: ProjectPhase | null =
				this.ProjectPhaseFactory.generate_project_snapshot(file.path);

			if (!updated_project_phase_snapshot) {
				return;
			}

			const changes: string[] = [];
			if (current_project_phase_snapshot) {
				const change_analysis = this.check_frontmatter_differences(
					updated_project_phase_snapshot,
					current_project_phase_snapshot,
				);
				change_analysis.map((value) => changes.push(value));
			} else {
				this.required_properties.map((value) => changes.push(value));
			}

			if (changes.length === 0) {
				console.debug('No changes found for file: ', file.path);
				return;
			}

			this.snapshots.set(file.path, updated_project_phase_snapshot);

			if (changes.includes('end_to_start')) {
				this.build_dependency_graph();
				this.build_dependents_graph();

				this.run_dag_test();
			}
			if (this.dag_lock) {
				return;
			}

			const affected_dependents = this.find_affected_files(file.path);
			console.debug('affected dependents: ', affected_dependents);

			const sorted_affected_dependents =
				this.sort_affected_files(affected_dependents);
			console.debug('sorted dependents: ', sorted_affected_dependents);

			for (const dep of sorted_affected_dependents) {
				this.updateQueue.enqueue(() => this.update_file(dep));
			}
		} catch (error: unknown) {
			this.snapshots.delete(file.path);
			if (error instanceof Error) {
				console.error(error.message);
			} else {
				console.error('Unknown error:', error);
			}
			return;
		}
	}

	/**
	 * Handles file rename events by updating the dependency snapshot and rebuilding dependency graphs.
	 *
	 * Triggered when a file is renamed in Obsidian. Updates the internal snapshot to reflect the new file path,
	 * removes the old path entry, and rebuilds both the dependency and dependents graphs to maintain
	 * consistency in the property pipelines system.
	 *
	 * @param file - The renamed file object
	 * @param oldPath - The original file path before renaming
	 */
	private onrename_handler(file: TFile, oldPath: string) {
		console.debug('Rename triggered on file: ', file.path);
		const prerenamed_file_snapshot = this.snapshots.get(oldPath);
		if (prerenamed_file_snapshot) {
			this.snapshots.delete(oldPath);
			this.snapshots.set(file.path, prerenamed_file_snapshot);
			this.build_dependency_graph();
			this.build_dependents_graph();
			this.run_dag_test();
		}
		return;
	}

	/**
	 * Handles file deletion events.
	 * Removes the file's path from the snapshot cache and rebuilds dependency graphs.
	 *
	 * @param file - The deleted file object
	 */
	private ondelete_handler(file: TFile) {
		console.debug('Delete triggered on file: ', file.path);
		this.snapshots.delete(file.path);
		this.build_dependency_graph();
		this.build_dependents_graph();
		this.run_dag_test();
		return;
	}

	private async load_calendar() {
		const calendar_folder: TFolder | null = this.app.vault.getFolderByPath(
			this.calendar_folder_path,
		);
		if (!calendar_folder?.children) {
			return;
		}

		await Promise.all(
			calendar_folder.children.map(async (cal) => {
				if (cal instanceof TFile) {
					const content: string =
						await this.app.vault.cachedRead(cal);
					this.parse_calendar(cal.name, content);
				} else {
					console.error(
						'Received calendar is not a file: ',
						cal.name,
					);
				}
			}),
		);
	}

	/**
	 * Parses calendar data from a JSON file and stores holiday/public dates or personal absence dates.
	 *
	 * For 'PUBLIC HOLIDAYS' or 'COMPANY HOLIDAYS' calendars:
	 * - Extracts date ranges from calendar entries
	 * - Adds all dates to the global `holiday_dates` Set
	 *
	 * For other calendars:
	 * - Extracts date ranges from calendar entries
	 * - Stores dates in `personal_calendar_dates` Map with calendar name as key
	 *
	 * @param cal_file_name - Name of the calendar file (e.g., 'public_holidays.json')
	 * @param cal_content - Raw content of the calendar file as string
	 *
	 * @throws Logs error if calendar content fails to parse to valid JSON
	 * @throws Logs error if date range splitting fails for any entry
	 */
	private parse_calendar(cal_file_name: string, cal_content: string): void {
		const cal_name: string = cal_file_name
			.replace('.json', '')
			.toUpperCase();
		console.debug('Parsing calendar: ', cal_name);
		if (cal_name === 'PUBLIC HOLIDAYS' || cal_name === 'COMPANY HOLIDAYS') {
			const cal_json: JSON | null =
				parse_cal_string_to_cal_json(cal_content);
			if (!cal_json) {
				console.error(
					'Error while parsing calendar content to JSON for calendar: ',
					cal_file_name,
				);
				return;
			}

			for (const [_key, value] of Object.entries(cal_json)) {
				if (typeof value !== 'string') {
					continue;
				}
				const dates_list = this.split_date_range(value);
				if (!dates_list || !Array.isArray(dates_list)) {
					console.error(
						"Something's wrong with the calendar: ",
						cal_name,
					);
					continue;
				}

				for (const date_entry of dates_list) {
					this.holiday_dates.add(date_entry);
				}
			}
		} else {
			const cal_json: JSON | null =
				parse_cal_string_to_cal_json(cal_content);
			if (!cal_json || !Array.isArray(cal_json)) {
				console.error(
					'Error while parsing calendar content to JSON for calendar: ',
					cal_file_name,
				);
				return;
			}
			const personal_absence_dates: Set<Dayjs> = new Set();

			for (const date_entry of cal_json) {
				if (typeof date_entry !== 'string') {
					continue;
				}
				const dates_list = this.split_date_range(date_entry);
				if (!dates_list) {
					console.error(
						"Something's wrong with the calendar: ",
						cal_name,
					);
					continue;
				}
				for (const date_entry of dates_list) {
					personal_absence_dates.add(date_entry);
				}
			}
			this.personal_calendar_dates.set(
				cal_name.toUpperCase(),
				personal_absence_dates,
			);
		}
	}

	/**
	 * Splits a date string into an array of Dayjs objects.
	 *
	 * Handles two formats:
	 * - Single date: "YYYY-MM-DD" → [Dayjs]
	 * - Date range: "YYYY-MM-DD to YYYY-MM-DD" → [Dayjs, Dayjs, ..., Dayjs]
	 *
	 * Returns null for invalid formats or dates.
	 */
	private split_date_range(date_string: string): Array<Dayjs> | null {
		const parts: Array<string> = date_string
			.split(/\s+to\s+/)
			.map((d) => d.trim());

		if (parts.length === 1) {
			const cal_date: Dayjs = dayjs(parts[0], 'YYYY-MM-DD', true);
			if (cal_date.isValid()) {
				return [cal_date];
			}
		}

		if (parts.length === 2) {
			const cal_date_range_start: Dayjs = dayjs(
				parts[0],
				'YYYY-MM-DD',
				true,
			);
			const cal_date_range_end: Dayjs = dayjs(
				parts[1],
				'YYYY-MM-DD',
				true,
			);
			if (
				cal_date_range_start.isValid() &&
				cal_date_range_end.isValid()
			) {
				const dates_range = [];
				let date_pos = cal_date_range_start;
				dates_range.push(cal_date_range_start);
				while (date_pos < cal_date_range_end) {
					const next_date = date_pos.add(1, 'days');
					date_pos = next_date;
					dates_range.push(next_date);
				}
				return dates_range;
			}
		}

		return null;
	}

	/**
	 * Generates snapshots of frontmatter metadata for all valid markdown files in the vault.
	 *
	 * Iterates through each markdown file, validates it, and extracts frontmatter fields:
	 * - start_date
	 * - end_date
	 * - duration_wd
	 * - end_to_start (array of strings)
	 *
	 * Stores snapshots in this.snapshot map with file path as key.
	 * Skips files without frontmatter or invalid according to validate_file().
	 */
	private generate_snapshots() {
		const cached_file_paths: string[] =
			this.app.metadataCache.getCachedFiles();
		for (const file_path of cached_file_paths) {
			const file_cache: CachedMetadata | null =
				this.app.metadataCache.getCache(file_path);

			if (!file_cache || !this.validate_file(file_path, file_cache)) {
				continue;
			}
			const project_phase: ProjectPhase | null =
				this.ProjectPhaseFactory.generate_project_snapshot(file_path);
			if (project_phase && project_phase.is_valid) {
				this.snapshots.set(project_phase.file_path, project_phase);
			}
		}
	}

	private build_dependency_graph(): void {
		console.debug('GRAPH - Building dependency graph');
		const graph: Map<string, string[]> = new Map();

		this.snapshots.forEach((snapshot, path, _map) => {
			const dep_paths: string[] = [];

			const end_to_start_deps = snapshot.end_to_start;
			if (end_to_start_deps) {
				end_to_start_deps.forEach((dependency: end_to_start_dep) => {
					if (
						Object.prototype.hasOwnProperty.call(
							dependency,
							'dependency_path',
						) &&
						Object.prototype.hasOwnProperty.call(
							dependency,
							'has_valid_tag',
						) &&
						dependency.has_valid_tag
					) {
						dep_paths.push(dependency.dependency_path);
					}
				});
			}
			graph.set(path, dep_paths);
			return;
		});
		this.dependency_graph = graph;
		return;
	}

	/**
	 * Builds a dependency graph from frontmatter links in markdown files.
	 *
	 * The graph represents dependencies where each key is a file path and its
	 * value is an array of file paths that it depends on (via 'end_to_start' frontmatter links).
	 *
	 * Skips files that fail validation or have no valid frontmatter links.
	 *
	 * @returns A Map where keys are file paths and values are arrays of dependent file paths.
	 *          Files with no dependencies are not included in the map.
	 */
	// 	private build_dependency_graph(): void {
	// 		console.debug('GRAPH - Building dependency graph');
	// 		const graph: Map<string, string[]> = new Map();
	// 		const snapshot_paths: string[] = Array.from(this.snapshots.keys());
	//
	// 		for (const file_path of snapshot_paths) {
	// 			const file_cache: CachedMetadata | null =
	// 				this.app.metadataCache.getCache(file_path);
	//
	// 			const links = file_cache?.frontmatterLinks?.filter((link) =>
	// 				link.key.startsWith('end_to_start'),
	// 			);
	//
	// 			if (!links) {
	// 				console.debug(
	// 					'Could not find frontmatterLinks on file: ',
	// 					file_path,
	// 				);
	// 				continue;
	// 			}
	// 			const deps = links.map((value) => {
	// 				const dep_file: TFile | null =
	// 					this.app.metadataCache.getFirstLinkpathDest(
	// 						value.link,
	// 						file_path,
	// 					);
	//
	// 				if (dep_file && typeof dep_file.path === 'string') {
	// 					console.debug('Found dep file: ', dep_file);
	// 					return dep_file.path;
	// 				} else {
	// 					console.debug(
	// 						'DEPENDENCY GRAPH - Could not find the file for a dependency link:',
	// 						value.link,
	// 					);
	// 					return null;
	// 				}
	// 			});
	// 			const deps_filtered: string[] = deps.filter(
	// 				(path): path is string => {
	// 					return path !== null && snapshot_paths.includes(path);
	// 				},
	// 			);
	// 			graph.set(file_path, deps_filtered);
	// 		}
	//
	// 		this.dependency_graph = graph;
	// 		console.debug('GRAPH - Generated dependency graph: ', graph);
	// 	}

	/**
	 * Detects a cycle in a directed graph starting from a given node.
	 *
	 * Uses DFS with recursion stack tracking to identify cycles. When a node is
	 * encountered that is already in the recursion stack, a cycle is detected and
	 * the path from that node back to itself is returned.
	 *
	 * @param node - The starting node for cycle detection
	 * @param graph - Adjacency list representation of the graph (node -> neighbors)
	 * @param visited - Set of nodes already fully processed (to avoid reprocessing)
	 * @param rec_stack - Set of nodes in the current recursion stack (for cycle detection)
	 * @param cycle_path - Current path being explored (used internally for cycle reconstruction)
	 *
	 * @returns The cycle path as an array of node names if a cycle is found, otherwise null
	 *
	 * @example
	 * ```ts
	 * const graph = new Map<string, string[]>([
	 *   ['A', ['B']],
	 *   ['B', ['C']],
	 *   ['C', ['A']]
	 * ]);
	 * const visited = new Set<string>();
	 * const recStack = new Set<string>();
	 * const result = has_cycle('A', graph, visited, recStack);
	 * // result will be ['A', 'B', 'C', 'A']
	 * ```
	 */
	private has_cycle(
		node: string,
		graph: Map<string, string[]>,
		visited: Set<string>,
		rec_stack: Set<string>,
		cycle_path: string[] = [],
	): string[] | null {
		if (rec_stack.has(node)) {
			// Cycle detected, build path from current node back to node
			const cycle_start_index = cycle_path.indexOf(node);
			const cycle = cycle_path.slice(cycle_start_index);
			cycle.push(node); // Add start node to end to complete cycle
			return cycle;
		}

		if (visited.has(node)) return null;

		visited.add(node);
		rec_stack.add(node);
		cycle_path.push(node);

		for (const neighbor of graph.get(node) || []) {
			const result = this.has_cycle(
				neighbor,
				graph,
				visited,
				rec_stack,
				cycle_path,
			);
			if (result) return result;
		}

		rec_stack.delete(node);
		cycle_path.pop();
		return null;
	}

	/**
	 * Inverts a dependency graph so dependents become keys and dependencies become values.
	 *
	 * Takes a graph where each key is a path and its value is an array of dependencies.
	 * Returns a new graph where each key is a dependency and its value is an array of paths
	 * that depend on it.
	 *
	 * @param graph - The original dependency graph as a Map<string, string[]>
	 * @returns A new Map<string, string[]> representing the inverted graph
	 */
	private build_dependents_graph(): void {
		console.debug('GRAPH - Building dependents graph');
		const graph = this.dependency_graph;
		const dependents = new Map<string, string[]>();
		for (const [path, deps] of graph) {
			for (const dep of deps) {
				const list = dependents.get(dep) ?? [];
				list.push(path);
				dependents.set(dep, list);
			}
		}
		this.dependents_graph = dependents;
		console.debug(
			'GRAPH - Generated dependents graph',
			this.dependents_graph,
		);
	}

	/**
	 * Finds all files affected by a change at the given start path by traversing dependents.
	 *
	 * Uses a depth-first search to collect all files that depend (directly or indirectly)
	 * on the file at `start_path`. The dependency graph is provided via the `dependents`
	 * map, where each key is a file path and its value is an array of files that depend on it.
	 *
	 * @param start_path - The file path where the change originated. This file is always
	 *                     included in the result, even if it has no dependents.
	 * @param dependents - A map representing the dependency graph. Keys are file paths,
	 *                     and values are arrays of file paths that depend on the key.
	 *
	 * @returns A Set containing all affected file paths, including the start path and all
	 *          files reachable through the dependency graph.
	 */
	private find_affected_files(start_path: string): Set<string> {
		const affected: Set<string> = new Set([start_path]);
		const to_visit: string[] = [start_path];

		while (to_visit.length > 0) {
			const current = to_visit.pop() as string;
			for (const dependent of this.dependents_graph.get(current) ?? []) {
				if (!affected.has(dependent)) {
					affected.add(dependent);
					to_visit.push(dependent);
				}
			}
		}
		return affected;
	}

	/**
	 * Sorts affected files based on their dependencies to ensure correct processing order.
	 *
	 * Uses depth-first search to traverse the dependency graph, visiting dependencies
	 * before the files that depend on them. This ensures that files are processed in
	 * an order where all dependencies are resolved before the files that require them.
	 *
	 * @param affected_list - Set of file paths that need to be processed
	 * @returns Array of file paths sorted in dependency-resolved order
	 */
	private sort_affected_files(affected_list: Set<string>): string[] {
		const dependency_graph = this.dependency_graph;
		const visited = new Set<string>();
		const order: string[] = [];

		function visit(path: string) {
			if (visited.has(path)) return;
			visited.add(path);

			for (const dep of dependency_graph.get(path) ?? []) {
				if (affected_list.has(dep)) {
					visit(dep);
				}
			}
			order.push(path);
		}

		for (const path of affected_list) {
			visit(path);
		}

		return order;
	}

	/**
	 * Validates a file against a set of rules.
	 *
	 * Checks:
	 * - File must be a markdown file (.md extension)
	 * - Must have frontmatter
	 * - Must contain all required properties
	 * - Must have valid start_date and end_date in frontmatter
	 * - duration_wd must be a positive number
	 * - If end_to_start exists, must be an array of wiki-style links
	 * - If tag_filter is set, file must contain the specified tag
	 *
	 * @param file_path - Path to the file being validated
	 * @param file_cache - Cached metadata for the file
	 * @returns true if file passes all validation rules, false otherwise
	 */
	private validate_file(file_path: string, file_cache: CachedMetadata) {
		console.debug('Validating file: ', file_path);
		console.debug('Received cache to validate: ', file_cache);

		if (!file_path.endsWith('.md')) {
			console.debug('Validation failed on extension');
			return false;
		}

		if (!file_cache?.frontmatter) {
			console.debug('Validation failed on missing frontmatter');
			return false;
		}

		const file_frontmatter: FrontMatterCache = file_cache.frontmatter;
		const file_fm_keys = Object.keys(file_frontmatter);
		const tags: string[] = Array.isArray(file_frontmatter.tags)
			? file_frontmatter.tags.filter(
					(t): t is string => typeof t === 'string',
				)
			: [];

		if (this.tag_filter && !tags.includes(this.tag_filter)) {
			console.debug('Validation failed on missing tag');
			this.snapshots.delete(file_path);
			return false;
		}
		for (const required_property of this.required_properties) {
			if (!file_fm_keys.includes(required_property)) {
				console.debug('Validation failed on missing required property');
				this.snapshots.delete(file_path);
				return false;
			}
		}

		console.debug('File is valid: ', file_path);
		return true;
	}

	/**
	 * Compares two frontmatter caches and identifies differences between them.
	 *
	 * Checks for added, removed, and changed properties in the current frontmatter
	 * compared to a previous state. Handles primitive values (strings, numbers),
	 * arrays, and nested structures through deep equality checks.
	 *
	 * @param current_frontmatter - The current frontmatter cache to compare against
	 * @param previous_frontmatter - The previous frontmatter cache state
	 * @returns Object containing three arrays:
	 *   - added: Properties present in current but not in previous
	 *   - removed: Properties present in previous but not in current
	 *   - changed: Properties with different values between the two states
	 */
	private check_frontmatter_differences(
		current_frontmatter: ProjectPhase,
		previous_frontmatter: ProjectPhase,
	): string[] {
		console.debug('Checking differences');
		console.debug('Received current frontmatter: ', current_frontmatter);
		console.debug('Received previous frontmatter', previous_frontmatter);

		const changed: string[] = [];

		if (!current_frontmatter.is_valid) {
			return changed;
		}
		if (
			current_frontmatter &&
			previous_frontmatter &&
			Object.prototype.hasOwnProperty.call(
				current_frontmatter,
				'start_date',
			) &&
			Object.prototype.hasOwnProperty.call(
				previous_frontmatter,
				'start_date',
			) &&
			current_frontmatter.start_date &&
			previous_frontmatter.start_date
		) {
			const result = current_frontmatter.start_date.isSame(
				previous_frontmatter.start_date,
			);
			if (!result) {
				changed.push('start_date');
			}
		}

		if (
			current_frontmatter &&
			previous_frontmatter &&
			Object.prototype.hasOwnProperty.call(
				current_frontmatter,
				'end_date',
			) &&
			Object.prototype.hasOwnProperty.call(
				previous_frontmatter,
				'end_date',
			) &&
			current_frontmatter.end_date &&
			previous_frontmatter.end_date
		) {
			const result = current_frontmatter.end_date.isSame(
				previous_frontmatter.end_date,
			);
			if (!result) {
				changed.push('end_date');
			}
		}

		if (
			current_frontmatter &&
			previous_frontmatter &&
			Object.prototype.hasOwnProperty.call(
				current_frontmatter,
				'duration_wd',
			) &&
			Object.prototype.hasOwnProperty.call(
				previous_frontmatter,
				'duration_wd',
			)
		) {
			const result =
				current_frontmatter.duration_wd ===
				previous_frontmatter.duration_wd;
			if (!result) {
				changed.push('duration_wd');
			}
		}

		if (
			current_frontmatter.responsible !== previous_frontmatter.responsible
		) {
			changed.push('responsible');
		}

		if (
			current_frontmatter &&
			previous_frontmatter &&
			current_frontmatter.end_to_start &&
			previous_frontmatter.end_to_start
		) {
			const result =
				this.deep_set_equality_check(
					current_frontmatter.end_to_start,
					previous_frontmatter.end_to_start,
				) ||
				this.deep_set_equality_check(
					previous_frontmatter.end_to_start,
					current_frontmatter.end_to_start,
				);
			if (!result) {
				changed.push('end_to_start');
			}
		}

		return changed;
	}

	private deep_set_equality_check(
		a: Set<end_to_start_dep>,
		b: Set<end_to_start_dep>,
	): boolean {
		if (a.size !== b.size) return false;
		for (const item of a) {
			const found = Array.from(b).find(
				(b_item) =>
					b_item.dependency_path === item.dependency_path &&
					b_item.has_valid_tag === item.has_valid_tag,
			);
			if (!found) return false;
		}
		return true;
	}

	private deep_equality_check(
		a: string | number,
		b: string | number,
	): boolean {
		if (a === b) {
			return true;
		}

		return false;
	}

	private deep_array_equality_check(
		a: Array<string>,
		b: Array<string>,
	): boolean {
		if (a.length !== b.length) {
			return false;
		}

		const a_set = new Set(a);
		const b_set = new Set(b);
		const in_a_notin_b = new Set([...a_set].filter((x) => !b_set.has(x)));
		const in_b_notin_a = new Set([...b_set].filter((x) => !a_set.has(x)));
		return (
			a_set.size === b_set.size &&
			in_a_notin_b.size === 0 &&
			in_b_notin_a.size === 0
		);
	}

	private run_audit() {
		this.snapshots.forEach((current_snapshot) => {
			const dependencies_end_dates: Set<Dayjs> = new Set();
			const end_to_start_deps = current_snapshot.end_to_start;
			if (!end_to_start_deps) {
				return;
			}
			end_to_start_deps.forEach((dependency: end_to_start_dep) => {
				if (
					!Object.prototype.hasOwnProperty.call(
						dependency,
						'dependency_path',
					) ||
					!Object.prototype.hasOwnProperty.call(
						dependency,
						'has_valid_tag',
					) ||
					!dependency.has_valid_tag
				) {
					return;
				}
				const dependency_snapshot = this.snapshots.get(
					dependency.dependency_path,
				);
				if (
					!dependency_snapshot ||
					!(dependency_snapshot instanceof ProjectPhase) ||
					!Object.prototype.hasOwnProperty.call(
						dependency,
						'end_date',
					)
				) {
					return;
				}
				const dependency_end_date = dependency_snapshot.end_date;
				if (
					!dependency_end_date ||
					!(dependency_end_date instanceof Dayjs) ||
					!dayjs(dependency_end_date).isValid()
				) {
					return;
				}
				dependencies_end_dates.add(dependency_end_date);
			});

			const new_dates: updated_frontmatter | null =
				this.calculate_new_dates(
					current_snapshot,
					dependencies_end_dates,
				);

			if (!new_dates) {
				return;
			}
			const recalculated_snapshot =
				this.ProjectPhaseFactory.generate_static_project_snapshot(
					current_snapshot.file_path,
					new_dates,
				);

			if (!recalculated_snapshot) {
				return;
			}
			const diff = this.check_frontmatter_differences(
				current_snapshot,
				recalculated_snapshot,
			);

			for (const change of diff) {
				if (
					!Object.prototype.hasOwnProperty.call(
						current_snapshot,
						change,
					)
				) {
					continue;
				}
				const current_value: string = current_snapshot[
					change
				] as string;
				const updated_value: string = recalculated_snapshot[
					change
				] as string;
				const change_audit_result: audit_result = {
					change_entity: change,
					current_value: current_value,
					updated_value: updated_value,
				};

				this.dates_audit_results.set(current_snapshot.file_path, [
					change_audit_result,
				]);

				console.debug(
					'AUDIT - Difference detected',
					current_snapshot.file_path,
					current_snapshot[change],
					recalculated_snapshot[change],
				);
			}
		});
	}
	/**
	 * Runs an audit on all markdown files in the vault to validate and update date-related frontmatter properties.
	 *
	 * Process:
	 * 1. Retrieves all markdown files from the vault
	 * 2. For each file:
	 *    - Gets file cache metadata
	 *    - Validates file structure and required fields
	 *    - Extracts frontmatter dependencies and calculates new dates
	 *    - Compares current frontmatter with calculated values
	 *    - Records any differences in the audit results
	 *
	 * The audit tracks changes to:
	 * - start_date
	 * - end_date
	 * - duration_wd (working days)
	 * - duration_total (total days)
	 *
	 * Results are stored in this.dates_audit_results with file paths as keys.
	 */
	// 	private run_audit() {
	// 		const snapshot_paths: string[] = Array.from(this.snapshots.keys());
	// 		for (const file_path of snapshot_paths) {
	// 			console.debug('AUDIT - Auditing file: ', file_path);
	// 			const file_cache: CachedMetadata | null =
	// 				this.app.metadataCache.getCache(file_path);
	// 			if (!file_cache) {
	// 				console.error(
	// 					'AUDIT - Could not get file cache for: ',
	// 					file_path,
	// 				);
	// 				continue;
	// 			}
	//
	// 			const { frontmatter, upstream_dep_end_dates } =
	// 				this.get_frontmatter_dependencies(file_path, file_cache);
	//
	// 			const result = this.calculate_new_dates(
	// 				frontmatter,
	// 				upstream_dep_end_dates,
	// 			);
	//
	// 			const updated_frontmatter: FrontMatterCache = {
	// 				start_date: result.start_date?.format('YYYY-MM-DD'),
	// 				end_date: result.end_date?.format('YYYY-MM-DD'),
	// 				duration_wd: result.duration_wd,
	// 				end_to_start: frontmatter.end_to_start as string[],
	// 			};
	//
	// 			const current_snapshot = this.snapshots.get(file_path);
	// 			if (!current_snapshot) {
	// 				continue;
	// 			}
	// 			const updated_snapshot = new ProjectPhaseFactory(
	// 				file_path,
	// 				updated_frontmatter,
	// 			);
	//
	// 			const diff = this.check_frontmatter_differences(
	// 				current_snapshot,
	// 				updated_snapshot,
	// 			);
	//
	// 			if (diff.length === 0) {
	// 				continue;
	// 			}
	//
	// 			for (const change of diff) {
	// 				if (
	// 					!Object.prototype.hasOwnProperty.call(
	// 						current_snapshot,
	// 						change,
	// 					)
	// 				) {
	// 					continue;
	// 				}
	// 				const current_value: string = String(current_snapshot[change]);
	// 				const updated_value: string = String(updated_snapshot[change]);
	// 				const change_audit_result: audit_result = {
	// 					change_entity: change,
	// 					current_value: current_value,
	// 					updated_value: updated_value,
	// 				};
	//
	// 				this.dates_audit_results.set(file_path, [change_audit_result]);
	//
	// 				console.debug(
	// 					'AUDIT - Difference detected',
	// 					file_path,
	// 					current_snapshot[change],
	// 					updated_snapshot[change],
	// 				);
	// 			}
	// 		}
	// 	}

	/**
	 * Runs a cycle detection test on the dependency graph.
	 *
	 * Checks for circular dependencies in the graph. If any cycle is found:
	 * - Stores the cycle path in `dag_audit_results`
	 * - Displays a notice to the user
	 * - Returns false
	 *
	 * If no cycles are found:
	 * - Sets `dag_lock` to false
	 * - Refreshes the sidebar
	 * - Returns true
	 *
	 * @returns true if no cycles detected, false if cycles found
	 */
	private run_dag_test(): boolean {
		this.dag_lock = true;
		this.dag_audit_results = [];
		const graph = this.dependency_graph;
		const visited = new Set<string>();

		console.debug('Received graph: ', graph);
		for (const node of graph.keys()) {
			if (!visited.has(node)) {
				const cycle = this.has_cycle(
					node,
					graph,
					visited,
					new Set<string>(),
				);
				if (cycle) {
					console.debug('Cycle detected: ', cycle);
					this.dag_audit_results.push(String(cycle.join(' > ')));
					this.refresh_sidebar();
					new Notice(
						`⛔ Circular dependency detected. \nCheck audit sidebar for more info !`,
						10000,
					);

					return false;
				}
			}
		}

		this.dag_lock = false;
		this.refresh_sidebar();
		return true;
	}

	private async update_file(file_path: string) {
		console.debug('FILE UPDATE - updating: ', file_path);
		const dependencies_end_dates: Set<Dayjs> = new Set();

		const current_snapshot = this.snapshots.get(file_path);
		if (!current_snapshot) {
			return;
		}

		const end_to_start_deps = current_snapshot.end_to_start;
		if (!end_to_start_deps) {
			return;
		}
		end_to_start_deps.forEach((dependency: end_to_start_dep) => {
			if (
				!Object.prototype.hasOwnProperty.call(
					dependency,
					'dependency_path',
				) ||
				!Object.prototype.hasOwnProperty.call(
					dependency,
					'has_valid_tag',
				) ||
				!dependency.has_valid_tag
			) {
				return;
			}

			const dependency_snapshot = this.snapshots.get(
				dependency.dependency_path,
			);
			if (
				!dependency_snapshot ||
				!Object.prototype.hasOwnProperty.call(
					dependency_snapshot,
					'end_date',
				)
			) {
				return;
			}

			const dependency_end_date = dependency_snapshot.end_date;
			if (!dependency_end_date || !dayjs(dependency_end_date).isValid()) {
				return;
			}
			dependencies_end_dates.add(dependency_end_date);
		});

		const new_dates: updated_frontmatter | null = this.calculate_new_dates(
			current_snapshot,
			dependencies_end_dates,
		);

		if (!new_dates) {
			return;
		}

		const recalculated_snapshot =
			this.ProjectPhaseFactory.generate_static_project_snapshot(
				current_snapshot.file_path,
				new_dates,
			);

		if (!recalculated_snapshot) {
			return;
		}

		await this.save_updated_frontmatter(
			recalculated_snapshot.file_path,
			recalculated_snapshot,
		);
		this.dates_audit_results.delete(file_path);
		new Notice(`${file_path} updated`);
	}

	/**
	 * Checks if frontmatter is up to date with new dates.
	 *
	 * Compares normalized start/end dates, duration_wd and duration_total
	 * between existing frontmatter and new values.
	 *
	 * @param frontmatter - Existing frontmatter cache
	 * @param new_dates - New frontmatter values to compare against
	 * @returns true if all values match, false otherwise
	 */
	private is_up_to_date(
		frontmatter: FrontMatterCache,
		new_dates: updated_frontmatter,
	): boolean {
		return (
			normalise_date(frontmatter.start_date as string) ===
				new_dates.start_date.format('YYYY-MM-DD') &&
			normalise_date(frontmatter.end_date as string) ===
				new_dates.end_date.format('YYYY-MM-DD') &&
			Number(frontmatter.duration_wd) === new_dates.duration_wd &&
			Number(frontmatter.duration_total) === new_dates.duration_total
		);
	}

	/**
	 * Saves updated frontmatter to a file with new date and duration values.
	 *
	 * Updates the file's frontmatter with the provided start/end dates and durations.
	 * Waits for cache to update after saving.
	 *
	 * @param file_path - Path to the file to update
	 * @param new_dates - Object containing updated frontmatter values:
	 *   - start_date: Moment date for start date
	 *   - end_date: Moment date for end date
	 *   - duration_wd: Duration in working days
	 *   - duration_total: Total duration
	 *
	 * @throws Will silently return if file cannot be found
	 */
	private async save_updated_frontmatter(
		file_path: string,
		updated_snapshot: ProjectPhase,
	): Promise<boolean> {
		const file = this.app.vault.getFileByPath(file_path);
		if (!file || this.dag_lock) return false;

		let applied = false;
		let previous_snapshot: ProjectPhase | undefined;

		try {
			await this.app.fileManager.processFrontMatter(
				file,
				(fm: unknown) => {
					if (this.dag_lock) return;

					if (!isProjectFrontMatter(fm)) {
						throw new Error('Invalid frontmatter structure');
					}
					if (updated_snapshot.start_date_strfmt) {
						fm.start_date = updated_snapshot.start_date_strfmt;
					}
					if (updated_snapshot.end_date_strfmt) {
						fm.end_date = updated_snapshot.end_date_strfmt;
					}
					if (updated_snapshot.duration_wd) {
						fm.duration_wd = updated_snapshot.duration_wd;
					}
					if (updated_snapshot.duration_total) {
						fm.duration_total = updated_snapshot.duration_total;
					}

					previous_snapshot = this.snapshots.get(file_path);
					this.snapshots.set(file_path, updated_snapshot);
					applied = true;
				},
			);
		} catch (error: unknown) {
			if (applied && this.snapshots.get(file_path) === updated_snapshot) {
				if (previous_snapshot) {
					this.snapshots.set(file_path, previous_snapshot);
				} else {
					this.snapshots.delete(file_path);
				}
			}
			throw error;
		}

		if (!applied) return false;
		return true;
	}

	/**
	 * Retrieves end dates from upstream dependencies of a given file.
	 *
	 * Collects end dates from the frontmatter of all files that depend on the specified path.
	 * Skips entries without an end_date or with empty values.
	 *
	 * @param path - The file path whose upstream dependencies' end dates to fetch
	 * @returns Array of Dayjs objects representing the end dates from upstream dependencies
	 */
	private get_upstream_end_dates(path: string): Dayjs[] {
		const end_dates: Dayjs[] = [];

		for (const dep_path of this.dependency_graph.get(path) ?? []) {
			const dep_fm =
				this.app.metadataCache.getCache(dep_path)?.frontmatter;
			const end_date: string = String(dep_fm?.end_date ?? '');
			if (end_date === '') {
				continue;
			}
			end_dates.push(dayjs(end_date));
		}
		return end_dates;
	}

	/**
	 * Waits for the metadata cache to update with the expected frontmatter values.
	 *
	 * Polls the cache at regular intervals until either:
	 * - The cached frontmatter matches the expected values (start_date, end_date, duration_wd)
	 * - The maximum number of checks is reached without a match
	 *
	 * @param file - The file whose cache is being checked
	 * @param expected_start - Expected normalized start date string in frontmatter
	 * @param expected_end - Expected normalized end date string in frontmatter
	 * @param expected_duration_wd - Expected duration in working days from frontmatter
	 *
	 * @returns Promise resolving to:
	 * - `true` if cache matches expected values within timeout
	 * - `false` if cache remains stale after all checks
	 *
	 * @throws No exceptions thrown directly, but underlying operations may fail
	 *
	 * @example
	 * ```ts
	 * const updated = await this.wait_for_cache_update(
	 *   file,
	 *   "2024-01-01",
	 *   "2024-01-31",
	 *   21
	 * );
	 * if (!updated) console.warn("Cache update timed out");
	 * ```
	 */
	private async wait_for_cache_update(
		file: TFile,
		expected_start: string,
		expected_end: string,
		expected_duration_wd: number,
	): Promise<boolean> {
		const max_checks = 60; // 60 checks
		const wait_ms = 50; // 50 ms apart = about 3 seconds max

		for (let check = 1; check <= max_checks; check++) {
			const cache: CachedMetadata | null =
				this.app.metadataCache.getFileCache(file);

			if (cache && cache.frontmatter) {
				const fm: FrontMatterCache = cache.frontmatter;

				const cache_start = normalise_date(fm.start_date as string);
				const cache_end = normalise_date(fm.end_date as string);
				const cache_duration_wd = Number(fm.duration_wd);

				if (
					cache_start === expected_start &&
					cache_end === expected_end &&
					cache_duration_wd === expected_duration_wd
				) {
					console.debug(
						'Cache is up to date for file: ',
						file.path,
						'- after',
						check,
						'checks',
					);
					return true;
				}
			}

			await sleep_promise(wait_ms);
		}

		console.warn(
			'Cache still stale after waiting for file: ',
			file.path,
			this.app.metadataCache.getFileCache(file)?.frontmatter,
		);
		return false;
	}

	/**
	 * Calculates new start and end dates based on frontmatter and upstream dependencies.
	 *
	 * Takes the frontmatter containing task metadata and an array of upstream dependency
	 * end dates. Uses business day calculations while considering working days, holidays,
	 * and personal calendars (including responsible person absences).
	 *
	 * If upstream dependencies exist, uses the latest one as the start date.
	 * Otherwise uses the frontmatter's start_date. Adjusts to next business day if
	 * start date falls on a non-working day.
	 *
	 * @param frontmatter - Front matter cache containing task metadata
	 * @param upstream_dep_end_dates - Array of upstream dependency end dates
	 * @returns Object containing calculated dates:
	 *   - start_date: The calculated start date (Dayjs)
	 *   - duration_wd: Duration in working days (number)
	 *   - duration_total: Total duration in calendar days (number)
	 *   - end_date: The calculated end date (Dayjs)
	 */
	calculate_new_dates(
		snapshot: ProjectPhase,
		upstream_dep_end_dates: Set<Dayjs>,
	): updated_frontmatter | null {
		console.debug('CALC NEW DATES - Received frontmatter: ', snapshot);
		console.debug(
			'CALC NEW DATES - Received deps: ',
			upstream_dep_end_dates,
		);
		console.debug(
			'CALC NEW DATES - Loaded general calendar dates: ',
			this.holiday_dates,
		);
		console.debug(
			'CALC NEW DATES - Loaded personal calendar dates: ',
			this.personal_calendar_dates,
		);

		if (
			!snapshot ||
			!snapshot.is_valid ||
			!Object.prototype.hasOwnProperty.call(snapshot, 'start_date') ||
			!Object.prototype.hasOwnProperty.call(snapshot, 'duration_wd')
		) {
			return null;
		}
		dayjs.setWorkingWeekdays(this.working_days);

		let responsible_key: string | null = null;

		if (
			snapshot &&
			Object.prototype.hasOwnProperty.call(snapshot, 'responsible') &&
			typeof snapshot.responsible === 'string'
		) {
			const responsible: string = snapshot.responsible;
			responsible_key =
				responsible
					.replace(/^\[\[|\]\]$/g, '')
					.split('|')[0]
					?.trim()
					.toUpperCase() || null;
		}

		// Single source of non-working days, deduplicated by formatted string
		const nonworking = new Set<string>();
		for (const d of this.holiday_dates)
			nonworking.add(d.format('YYYY-MM-DD'));

		const absences = responsible_key
			? this.personal_calendar_dates.get(responsible_key)
			: undefined;
		if (absences) {
			for (const d of absences) nonworking.add(d.format('YYYY-MM-DD'));
		}

		dayjs.setHolidays(Array.from(nonworking));

		console.debug(
			'CALC NEW DATES - Loaded holidays: ',
			dayjs.getHolidays(),
		);

		const duration_wd = Number(snapshot.duration_wd);
		let start_date: Dayjs | null = snapshot.start_date;

		if (!start_date) {
			return null;
		}
		if (upstream_dep_end_dates.size > 0) {
			const max_dep_date: Dayjs | null = dayjs.max(
				Array.from(upstream_dep_end_dates),
			);
			if (max_dep_date && dayjs(max_dep_date).isValid()) {
				start_date = max_dep_date;
			}
		}
		if (
			!start_date.isValid() ||
			!Number.isInteger(duration_wd) ||
			duration_wd <= 0
		) {
			throw new Error('Invalid start_date or duration_wd');
		}

		if (!start_date.isBusinessDay()) {
			start_date = start_date.nextBusinessDay();
		}

		const end_date = start_date.businessDaysAdd(duration_wd);
		const duration_total = end_date.diff(start_date, 'days');

		console.debug('CALC NEW DATES - Calculated new dates: ', {
			start_date,
			duration_wd,
			duration_total,
			end_date,
		});
		return { start_date, duration_wd, duration_total, end_date };
	}

	/**
	 * Refreshes the PM dates audit sidebar view.
	 *
	 * Iterates through all workspace leaves of type {@link PM_DATES_UPDATE_AUDIT_VIEW}
	 * and re-renders the results for any leaf containing a {@link PMAuditSidebarView} instance.
	 */
	private refresh_sidebar() {
		for (const leaf of this.app.workspace.getLeavesOfType(
			PM_DATES_UPDATE_AUDIT_VIEW,
		)) {
			if (leaf.view instanceof PMAuditSidebarView) {
				leaf.view.render_results();
			}
		}
	}
}

function parse_cal_string_to_cal_json(cal_content: string): JSON | null {
	try {
		const cal_json: unknown = JSON.parse(cal_content);
		if (cal_json && typeof cal_json === 'object') {
			return cal_json as JSON;
		} else {
			return null;
		}
	} catch {
		return null;
	}
}

function sleep_promise(ms: number): Promise<void> {
	return new Promise((resolve) => window.setTimeout(resolve, ms));
}

// Frontmatter values can come back as a string or as a Date object
// depending on how the YAML was written. Turn either into "YYYY-MM-DD".
function normalise_date(value: string) {
	if (value === null || value === undefined || !dayjs(value).isValid()) {
		return '';
	}
	return dayjs(value).format('YYYY-MM-DD');
}

export class AsyncQueue {
	private queue: Array<() => Promise<void>> = [];
	private isProcessing = false;

	enqueue(task: () => Promise<void>): void {
		this.queue.push(task);
		if (!this.isProcessing) {
			void this.process();
		}
	}

	private async process(): Promise<void> {
		this.isProcessing = true;
		try {
			while (this.queue.length > 0) {
				const task = this.queue.shift()!;
				try {
					await task();
				} catch (e) {
					console.error('Queue task failed', e);
				}
			}
		} finally {
			this.isProcessing = false;
		}
	}
}

function isProjectFrontMatter(fm: unknown): fm is ProjectFrontMatter {
	return typeof fm === 'object' && fm !== null;
}
