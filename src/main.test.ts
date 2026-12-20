import ProjectDatesUpdate, { ProjectDatesUpdate as ProjectDatesUpdateType } from './main';

import dayjs from 'dayjs';
import minMax from 'dayjs/plugin/minMax';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import dayjsBusinessDays from 'dayjs-business-days2';

dayjs.extend(minMax);
dayjs.extend(dayjsBusinessDays);
dayjs.extend(customParseFormat);

describe('calculate_new_dates', () => {
	let plugin;
	let upstream_dep_end_dates;

	beforeAll(async () => {
		plugin = new ProjectDatesUpdate();
		plugin.registerView = jest.fn();
		plugin.working_days = [0, 1, 2, 3, 4, 5, 6];
		await plugin.onload();
	});

	it('should use frontmatter start_date when no upstream dependencies', async () => {
		const frontmatter = {
			start_date: '2026-01-01',
			duration_wd: 5,
			end_date: '2026-01-05',
		};
		const upstream_dep_end_dates = [];

		const result = plugin.calculate_new_dates(
			frontmatter,
			upstream_dep_end_dates,
		);

		expect(result.start_date.format('YYYY-MM-DD')).toBe('2026-01-01');
		expect(result.duration_wd).toBe(5);
		expect(result.duration_total).toBe(5);
		expect(result.end_date.format('YYYY-MM-DD')).toBe('2026-01-06');
	});

	it('should use max upstream dependency end date + 1 day as start_date', async () => {
		const frontmatter = {
			start_date: '2026-01-01',
			duration_wd: 5,
			end_date: '2026-01-05',
		};
		const upstream_dep_end_dates = [
			dayjs('2026-01-10'),
			dayjs('2026-01-08'),
			dayjs('2026-01-12'),
		];

		const result = plugin.calculate_new_dates(
			frontmatter,
			upstream_dep_end_dates,
		);

		expect(result.start_date.format('YYYY-MM-DD')).toBe('2026-01-12');
		expect(result.duration_wd).toBe(5);
		expect(result.duration_total).toBe(5);
		expect(result.end_date.format('YYYY-MM-DD')).toBe('2026-01-17');
	});

	it('should calculate end_date as start_date + duration_wd days', async () => {
		const frontmatter = {
			start_date: '2026-01-01',
			duration_wd: 10,
			end_date: '2026-01-10',
		};
		const upstream_dep_end_dates = [];

		const result = plugin.calculate_new_dates(
			frontmatter,
			upstream_dep_end_dates,
		);

		expect(result.start_date.format('YYYY-MM-DD')).toBe('2026-01-01');
		expect(result.duration_wd).toBe(10);
		expect(result.duration_total).toBe(10);
		expect(result.end_date.format('YYYY-MM-DD')).toBe('2026-01-11');
	});

	it('should use end_to_start dates to calculate start_date when present', async () => {
		const frontmatter = {
			start_date: '2026-01-01',
			duration_wd: 5,
			end_date: '2026-01-05',
			end_to_start: ['2026-01-10', '2026-01-08'],
		};
		const upstream_dep_end_dates = [
			dayjs('2026-01-10'),
			dayjs('2026-01-08'),
		];

		const result = plugin.calculate_new_dates(
			frontmatter,
			upstream_dep_end_dates,
		);

		expect(result.start_date.format('YYYY-MM-DD')).toBe('2026-01-10');
		expect(result.duration_wd).toBe(5);
		expect(result.duration_total).toBe(5);
		expect(result.end_date.format('YYYY-MM-DD')).toBe('2026-01-15');
	});

	it('should ignore frontmatter start_date when end_to_start dates exist', async () => {
		// if there are dependencies, the start_date of the current phase
		// is not considered as it should be determined from the deps
		const frontmatter = {
			start_date: '2026-01-20',
			duration_wd: 3,
			end_date: '2026-01-22',
			end_to_start: ['2026-01-10', '2026-01-15'],
		};
		const upstream_dep_end_dates = [
			dayjs('2026-01-10'),
			dayjs('2026-01-15'),
		];

		const result = plugin.calculate_new_dates(
			frontmatter,
			upstream_dep_end_dates,
		);

		expect(result.start_date.format('YYYY-MM-DD')).toBe('2026-01-15');
		expect(result.duration_wd).toBe(3);
		expect(result.duration_total).toBe(3);
		expect(result.end_date.format('YYYY-MM-DD')).toBe('2026-01-18');
	});

	it('should handle empty end_to_start array', async () => {
		const frontmatter = {
			start_date: '2026-01-01',
			duration_wd: 5,
			end_date: '2026-01-05',
			end_to_start: [],
		};
		const upstream_dep_end_dates = [];

		const result = plugin.calculate_new_dates(
			frontmatter,
			upstream_dep_end_dates,
		);

		expect(result.start_date.format('YYYY-MM-DD')).toBe('2026-01-01');
		expect(result.duration_wd).toBe(5);
		expect(result.duration_total).toBe(5);
		expect(result.end_date.format('YYYY-MM-DD')).toBe('2026-01-06');
	});

	it('should recalculate dates when new dependency added', async () => {
		const frontmatter = {
			start_date: '2026-01-01',
			duration_wd: 5,
			end_date: '2026-01-05',
		};
		const upstream_dep_end_dates = [dayjs('2026-01-10')];

		const result = plugin.calculate_new_dates(
			frontmatter,
			upstream_dep_end_dates,
		);

		expect(result.start_date.format('YYYY-MM-DD')).toBe('2026-01-10');
		expect(result.duration_wd).toBe(5);
		expect(result.duration_total).toBe(5);
		expect(result.end_date.format('YYYY-MM-DD')).toBe('2026-01-15');

		// Add new dependency with later date
		const newUpstreamDeps = [
			...upstream_dep_end_dates,
			dayjs('2026-01-15'),
		];
		const newResult = plugin.calculate_new_dates(
			frontmatter,
			newUpstreamDeps,
		);

		expect(newResult.start_date.format('YYYY-MM-DD')).toBe('2026-01-15');
		expect(newResult.duration_wd).toBe(5);
		expect(newResult.duration_total).toBe(5);
		expect(newResult.end_date.format('YYYY-MM-DD')).toBe('2026-01-20');
	});
});

describe('calculate_new_dates with holidays and personal absences', () => {
	let plugin;
	let upstream_dep_end_dates;

	beforeAll(async () => {
		plugin = new ProjectDatesUpdate({}, {});
		plugin.registerView = jest.fn();
		plugin.working_days = [0, 1, 2, 3, 4, 5, 6];
		await plugin.onload();
	});

	it('should exclude holiday_dates when calculating business days', async () => {
		plugin.holiday_dates = new Set([
			dayjs('2026-01-02'),
			dayjs('2026-01-09'),
		]); // Fri Jan 2 and Fri Jan 9
		const frontmatter = {
			start_date: '2026-01-01',
			duration_wd: 10,
			end_date: '2026-01-05',
		};
		const upstream_dep_end_dates = [];

		const result = plugin.calculate_new_dates(
			frontmatter,
			upstream_dep_end_dates,
		);

		expect(result.start_date.format('YYYY-MM-DD')).toBe('2026-01-01');
		expect(result.duration_wd).toBe(10);
		expect(result.duration_total).toBe(12);
		expect(result.end_date.format('YYYY-MM-DD')).toBe('2026-01-13');
	});

	it('should exclude personal absences when calculating business days', async () => {
		plugin.holiday_dates = new Set([dayjs('2026-01-02')]);
		plugin.personal_calendar_dates = new Map([
			['JOHN', new Set([dayjs('2026-01-03'), dayjs('2026-01-04')])], // Sat Jan 3 and Sun Jan 4
		]);
		const frontmatter = {
			start_date: '2026-01-01',
			duration_wd: 5,
			end_date: '2026-01-05',
			responsible: 'john',
		};
		const upstream_dep_end_datesplugin = [];

		const result = plugin.calculate_new_dates(
			frontmatter,
			upstream_dep_end_dates,
		);

		expect(result.start_date.format('YYYY-MM-DD')).toBe('2026-01-01');
		expect(result.duration_wd).toBe(5);
		expect(result.duration_total).toBe(8); // 5 working days + 1 holiday + 2 personal absences
		expect(result.end_date.format('YYYY-MM-DD')).toBe('2026-01-09');
	});

	it('should exclude both holidays and personal absences when calculating business days', async () => {
		plugin.holiday_dates = new Set([
			dayjs('2026-01-02'),
			dayjs('2026-01-09'),
		]);
		plugin.personal_calendar_dates = new Map([
			['JOHN', new Set([dayjs('2026-01-03')])], // Sat Jan 3
		]);
		const frontmatter = {
			start_date: '2026-01-01',
			duration_wd: 5,
			end_date: '2026-01-05',
			responsible: 'john',
		};
		const upstream_dep_end_datesplugin = [];

		const result = plugin.calculate_new_dates(
			frontmatter,
			upstream_dep_end_dates,
		);

		expect(result.start_date.format('YYYY-MM-DD')).toBe('2026-01-01');
		expect(result.duration_wd).toBe(5);
		expect(result.duration_total).toBe(7); // 5 working days + 1 holidays + 1 personal absences
		expect(result.end_date.format('YYYY-MM-DD')).toBe('2026-01-08');
	});
});

describe('calculate_new_dates with limited working_days', () => {
	let plugin;
	let upstream_dep_end_dates;

	beforeAll(async () => {
		plugin = new ProjectDatesUpdate({}, {});
		plugin.registerView = jest.fn();
		plugin.working_days = [1, 2, 3, 4, 5];
		await plugin.onload();
	});

	it('should exclude holiday_dates when calculating business days', async () => {
		plugin.holiday_dates = new Set([
			dayjs('2026-01-02'),
			dayjs('2026-01-05'),
		]); // Fri Jan 2 and Mon Jan 5
		const frontmatter = {
			start_date: '2026-01-01',
			duration_wd: 10,
			end_date: '2026-01-05',
		};
		const upstream_dep_end_datesplugin = [];

		const result = plugin.calculate_new_dates(
			frontmatter,
			upstream_dep_end_dates,
		);

		expect(result.start_date.format('YYYY-MM-DD')).toBe('2026-01-01');
		expect(result.duration_wd).toBe(10);
		expect(result.duration_total).toBe(18);
		expect(result.end_date.format('YYYY-MM-DD')).toBe('2026-01-19');
	});

	it('should exclude personal absences when calculating business days', async () => {
		plugin.holiday_dates = new Set([]);
		plugin.personal_calendar_dates = new Map([
			['JOHN', new Set([dayjs('2026-01-05'), dayjs('2026-01-06')])], // Sat Jan 3 and Sun Jan 4
		]);
		const frontmatter = {
			start_date: '2026-01-01',
			duration_wd: 5,
			end_date: '2026-01-05',
			responsible: 'john',
		};
		const upstream_dep_end_datesplugin = [];

		const result = plugin.calculate_new_dates(
			frontmatter,
			upstream_dep_end_dates,
		);

		expect(result.start_date.format('YYYY-MM-DD')).toBe('2026-01-01');
		expect(result.duration_wd).toBe(5);
		expect(result.duration_total).toBe(11); // 5 working days + 2 personal absences
		expect(result.end_date.format('YYYY-MM-DD')).toBe('2026-01-12');
	});

	it('should exclude both holidays and personal absences when calculating business days', async () => {
		plugin.holiday_dates = new Set([
			dayjs('2026-01-02'),
			dayjs('2026-01-05'),
		]);
		plugin.personal_calendar_dates = new Map([
			['JOHN', new Set([dayjs('2026-01-06')])], // Sat Jan 3
		]);
		const frontmatter = {
			start_date: '2026-01-01',
			duration_wd: 5,
			end_date: '2026-01-05',
			responsible: 'john',
		};
		const upstream_dep_end_datesplugin = [];

		const result = plugin.calculate_new_dates(
			frontmatter,
			upstream_dep_end_dates,
		);

		expect(result.start_date.format('YYYY-MM-DD')).toBe('2026-01-01');
		expect(result.duration_wd).toBe(5);
		expect(result.duration_total).toBe(12); // 5 working days + 1 holidays + 1 personal absences
		expect(result.end_date.format('YYYY-MM-DD')).toBe('2026-01-13');
	});

	it('should push start_date to first working day if it falls on non-working day', async () => {
		plugin.holiday_dates = new Set([]);
		plugin.personal_calendar_dates = new Map([
			['JOHN', new Set([dayjs('2026-01-05')])], // Sat Jan 3
		]);

		// Saturday Jan 3 2026
		const frontmatter = {
			start_date: '2026-01-01',
			duration_wd: 1,
			end_date: '2026-01-02',
			responsible: 'john',
		};
		const upstream_dep_end_datesplugin = [dayjs('2026-01-05')];

		const result = plugin.calculate_new_dates(
			frontmatter,
			upstream_dep_end_dates,
		);

		expect(result.start_date.format('YYYY-MM-DD')).toBe('2026-01-06'); // Monday Jan 5
		expect(result.duration_wd).toBe(1);
		expect(result.duration_total).toBe(1);
		expect(result.end_date.format('YYYY-MM-DD')).toBe('2026-01-07');
	});
});

	describe('validate_file edge cases', () => {
	let plugin;
	let file_path;
	let data;
	let cache;

	beforeAll(async () => {
		plugin = new ProjectDatesUpdate({}, {});
		plugin.registerView = jest.fn();
		await plugin.onload();
	});

	beforeEach(() => {
		file_path = 'test.md';
		cache = { frontmatter: {} };
		plugin.required_properties = [
			'start_date',
			'end_date',
			'duration_wd',
			'end_to_start',
		];
	});

	it('should return false if start date is empty', () => {
		plugin.required_properties = [];
		cache.frontmatter = {
			start_date: '',
			end_date: '2023-01-10',
			duration_wd: 10,
			end_to_start: [],
		};
		expect(plugin.validate_file(file_path, cache)).toBe(false);
	});

	it('should return false if end date is empty', () => {
		plugin.required_properties = [];
		cache.frontmatter = {
			start_date: '2023-01-01',
			end_date: '',
			duration_wd: 10,
			end_to_start: [],
		};
		expect(plugin.validate_file(file_path, cache)).toBe(false);
	});

	it('should return true if end_to_start is empty', () => {
		plugin.required_properties = [];
		cache.frontmatter = {
			start_date: '2023-01-01',
			end_date: '2023-01-10',
			duration_wd: 10,
			end_to_start: [],
		};
		expect(plugin.validate_file(file_path, cache)).toBe(true);
	});

	it('should return false if file_cache is null', () => {
		cache = null;
		expect(plugin.validate_file(file_path, cache)).toBe(false);
	});

	it('should return false if file_cache.frontmatter is null', () => {
		cache.frontmatter = null;
		expect(plugin.validate_file(file_path, cache)).toBe(false);
	});

	it('should return false if file_cache.frontmatter is undefined', () => {
		cache.frontmatter = undefined;
		expect(plugin.validate_file(file_path, cache)).toBe(false);
	});

	it('should return false if duration_wd is negative number', () => {
		cache.frontmatter = {
			start_date: '2023-01-01',
			end_date: '2023-01-10',
			duration_wd: -5,
			end_to_start: [],
		};
		expect(plugin.validate_file(file_path, cache)).toBe(false);
	});

	it('should return false if duration_wd is zero', () => {
		cache.frontmatter = {
			start_date: '2023-01-01',
			end_date: '2023-01-10',
			duration_wd: 0,
			end_to_start: [],
		};
		expect(plugin.validate_file(file_path, cache)).toBe(false);
	});

	it('should return true if duration_wd is positive number', () => {
		cache.frontmatter = {
			start_date: '2023-01-01',
			end_date: '2023-01-10',
			duration_wd: 10,
			end_to_start: [],
		};
		expect(plugin.validate_file(file_path, cache)).toBe(true);
	});

	it('should return false if end_to_start is not an array', () => {
		cache.frontmatter = {
			start_date: '2023-01-01',
			end_date: '2023-01-10',
			duration_wd: 10,
			end_to_start: 'not an array',
		};
		expect(plugin.validate_file(file_path, cache)).toBe(false);
	});

	it('should return true if end_to_start is empty array', () => {
		cache.frontmatter = {
			start_date: '2023-01-01',
			end_date: '2023-01-10',
			duration_wd: 10,
			end_to_start: [],
		};
		expect(plugin.validate_file(file_path, cache)).toBe(true);
	});

	it('should return true if end_to_start is valid array', () => {
		cache.frontmatter = {
			start_date: '2023-01-01',
			end_date: '2023-01-10',
			duration_wd: 10,
			end_to_start: ['[[hello]]'],
		};
		expect(plugin.validate_file(file_path, cache)).toBe(true);
	});
});

	describe('deep_equality_check', () => {
	let plugin: ProjectDatesUpdateType;

	beforeEach(() => {
		plugin = new ProjectDatesUpdate();
	});

	it('should return true for identical strings', () => {
		// @ts-ignore - accessing private method for testing
		const result = plugin.deep_equality_check('value', 'value');
		expect(result).toBe(true);
	});

	it('should return false for different strings', () => {
		// @ts-ignore
		const result = plugin.deep_equality_check('value', 'other');
		expect(result).toBe(false);
	});

	it('should return true for empty strings', () => {
		// @ts-ignore
		const result = plugin.deep_equality_check('', '');
		expect(result).toBe(true);
	});

	it('should return false when comparing empty with non-empty', () => {
		// @ts-ignore
		const result = plugin.deep_equality_check('', 'value');
		expect(result).toBe(false);
	});
});

	describe('deep_array_equality_check', () => {
	let plugin: ProjectDatesUpdateType;

	beforeEach(() => {
		plugin = new ProjectDatesUpdate();
	});

	it('should return true for identical arrays', () => {
		// @ts-ignore
		const result = plugin.deep_array_equality_check(
			['a', 'b', 'c'],
			['a', 'b', 'c'],
		);
		expect(result).toBe(true);
	});

	it('should return true for arrays with same elements in different order', () => {
		// @ts-ignore
		const result = plugin.deep_array_equality_check(
			['a', 'b', 'c'],
			['c', 'b', 'a'],
		);
		expect(result).toBe(true);
	});

	it('should return false for arrays with different lengths', () => {
		// @ts-ignore
		const result = plugin.deep_array_equality_check(
			['a', 'b'],
			['a', 'b', 'c'],
		);
		expect(result).toBe(false);
	});

	it('should return false for arrays with different elements', () => {
		// @ts-ignore
		const result = plugin.deep_array_equality_check(['a', 'b'], ['a', 'c']);
		expect(result).toBe(false);
	});

	it('should return true for empty arrays', () => {
		// @ts-ignore
		const result = plugin.deep_array_equality_check([], []);
		expect(result).toBe(true);
	});

	it('should return false when comparing empty with non-empty array', () => {
		// @ts-ignore
		const result = plugin.deep_array_equality_check([], ['a']);
		expect(result).toBe(false);
	});

	it('should return true for arrays with duplicate values', () => {
		// @ts-ignore
		const result = plugin.deep_array_equality_check(
			['a', 'a', 'b'],
			['a', 'b', 'a'],
		);
		expect(result).toBe(true);
	});
});

	describe('dependency graphs', () => {
	let plugin: ProjectDatesUpdateType;
	let mockVault: any;
	let mockMetadataCache: any;

beforeEach(() => {
		plugin = new ProjectDatesUpdate();
		mockVault = {
			getMarkdownFiles: jest.fn(),
		};
		mockMetadataCache = {
			getFileCache: jest.fn(),
			getFirstLinkpathDest: jest.fn(),
		};
		plugin.app = {
			vault: mockVault,
			metadataCache: mockMetadataCache,
		};
	});

	describe('build_dependency_graph', () => {
		it('should build empty graph when no files present', () => {
			mockVault.getMarkdownFiles.mockReturnValue([]);
			plugin.build_dependency_graph();
			expect(plugin.dependency_graph.size).toBe(0);
		});

		it('should build graph with single file and no dependencies', () => {
			const file = { path: 'file1.md' };
			mockVault.getMarkdownFiles.mockReturnValue([file]);
			mockMetadataCache.getFileCache.mockReturnValue({
				frontmatter: {
					start_date: '2024-01-01',
					end_date: '2024-01-05',
					duration_wd: 5,
					end_to_start: [],
				},
				frontmatterLinks: [],
			});
			plugin.build_dependency_graph();
			expect(plugin.dependency_graph.size).toBe(1);
			expect(plugin.dependency_graph.get('file1.md')).toEqual([]);
		});

		it('should build graph with single dependency', () => {
			const file1 = { path: 'file1.md' };
			const file2 = { path: 'file2.md' };
			mockVault.getMarkdownFiles.mockReturnValue([file1, file2]);
			mockMetadataCache.getFileCache
				.mockReturnValueOnce({
					frontmatter: {
						path: 'file1.md',
						start_date: '2024-01-01',
						end_date: '2024-01-05',
						duration_wd: 5,
						end_to_start: [],
					},
					frontmatterLinks: [],
				})
				.mockReturnValueOnce({
					frontmatter: {
						path: 'file2.md',
						start_date: '2024-01-01',
						end_date: '2024-01-05',
						duration_wd: 5,
						end_to_start: ['[[file1.md]]'],
					},
					frontmatterLinks: [
						{
							key: 'end_to_start',
							link: 'file1',
						},
					],
				});
			mockMetadataCache.getFirstLinkpathDest.mockReturnValue(file1);
			plugin.build_dependency_graph();
			expect(plugin.dependency_graph.size).toBe(2);
			expect(plugin.dependency_graph.get('file2.md')).toEqual([
				'file1.md',
			]);
		});

		it('should build graph with multiple dependencies', () => {
			const file1 = { path: 'file1.md' };
			const file2 = { path: 'file2.md' };
			const file3 = { path: 'file3.md' };
			mockVault.getMarkdownFiles.mockReturnValue([file1, file2, file3]);
			mockMetadataCache.getFileCache
				.mockReturnValueOnce({
					frontmatter: {
						path: 'file1.md',
						start_date: '2024-01-01',
						end_date: '2024-01-05',
						duration_wd: 5,
						end_to_start: [],
					},
					frontmatterLinks: [],
				})
				.mockReturnValueOnce({
					frontmatter: {
						start_date: '2024-01-01',
						end_date: '2024-01-05',
						duration_wd: 5,
						end_to_start: ['[[file1.md]]', '[[file3.md]]'],
					},
					frontmatterLinks: [
						{
							key: 'end_to_start',
							link: 'file1',
						},
						{
							key: 'end_to_start',
							link: 'file3',
						},
					],
				})
				.mockReturnValueOnce({
					frontmatter: {
						start_date: '2024-01-01',
						end_date: '2024-01-05',
						duration_wd: 5,
						end_to_start: [],
					},
					frontmatterLinks: [],
				});
			mockMetadataCache.getFirstLinkpathDest
				.mockReturnValueOnce(file1)
				.mockReturnValueOnce(file2)
				.mockReturnValueOnce(file3);
			plugin.build_dependency_graph();
			expect(plugin.dependency_graph.size).toBe(3);
			expect(plugin.dependency_graph.get('file2.md')).toEqual([
				'file1.md',
				'file2.md',
			]);
		});

		it('should skip files with invalid frontmatter', () => {
			const file1 = { path: 'file1.md' };
			mockVault.getMarkdownFiles.mockReturnValue([file1]);
			mockMetadataCache.getFileCache.mockReturnValue({
				frontmatter: {
					start_date: '',
					end_date: '2024-01-05',
					duration_wd: 5,
					end_to_start: [],
				},
			});
			plugin.build_dependency_graph();
			expect(plugin.dependency_graph.size).toBe(0);
		});

		it('should skip files with missing frontmatter', () => {
			const file1 = { path: 'file1.md' };
			mockVault.getMarkdownFiles.mockReturnValue([file1]);
			mockMetadataCache.getFileCache.mockReturnValue(null);
			plugin.build_dependency_graph();
			expect(plugin.dependency_graph.size).toBe(0);
		});
	});

	describe('build_dependents_graph', () => {
		it('should build empty graph when dependency graph is empty', () => {
			plugin.dependency_graph = new Map();
			plugin.build_dependents_graph();
			expect(plugin.dependents_graph.size).toBe(0);
		});

		it('should build graph with single dependent', () => {
			plugin.dependency_graph = new Map([['file2.md', ['file1.md']]]);
			plugin.build_dependents_graph();
			expect(plugin.dependents_graph.size).toBe(1);
			expect(plugin.dependents_graph.get('file1.md')).toEqual([
				'file2.md',
			]);
		});

		it('should build graph with multiple dependents', () => {
			plugin.dependency_graph = new Map([
				['file2.md', ['file1.md']],
				['file3.md', ['file1.md']],
				['file4.md', ['file2.md']],
			]);
			plugin.build_dependents_graph();
			expect(plugin.dependents_graph.size).toBe(2);
			expect(plugin.dependents_graph.get('file1.md')).toEqual([
				'file2.md',
				'file3.md',
			]);
			expect(plugin.dependents_graph.get('file2.md')).toEqual([
				'file4.md',
			]);
		});

		it('should handle multiple dependencies for same file', () => {
			plugin.dependency_graph = new Map([
				['file3.md', ['file1.md', 'file2.md']],
			]);
			plugin.build_dependents_graph();
			expect(plugin.dependents_graph.size).toBe(2);
			expect(plugin.dependents_graph.get('file1.md')).toEqual([
				'file3.md',
			]);
			expect(plugin.dependents_graph.get('file2.md')).toEqual([
				'file3.md',
			]);
		});
	});
});

	describe('DAG cycle detection', () => {
		let plugin;
		let mockApp;

		beforeEach(() => {
			mockNotice = jest.fn();
			mockRefreshSidebar = jest.fn();

		mockApp = {
			vault: {
				getMarkdownFiles: jest.fn(),
			},
			metadataCache: {
				getFileCache: jest.fn(),
				getFirstLinkpathDest: jest.fn(),
			},
		};

		plugin = new ProjectDatesUpdate();
		plugin.app = mockApp;
		plugin.dag_lock = false;
		plugin.dag_audit_results = [];
		plugin.refresh_sidebar = mockRefreshSidebar;
		plugin.notice = mockNotice;
	});

	it('should not raise error when graph is acyclical', () => {
		const files = [
			{ path: 'a.md' },
			{ path: 'b.md' },
			{ path: 'c.md' },
			{ path: 'd.md' },
		];
		const caches = {
			'a.md': {
				frontmatter: {
					start_date: '2023-01-01',
					end_date: '2023-01-05',
					duration_wd: 5,
					end_to_start: ['[[b.md]]'],
				},
				frontmatterLinks: [{ key: 'end_to_start', link: 'b.md' }],
			},
			'b.md': {
				frontmatter: {
					start_date: '2023-01-02',
					end_date: '2023-01-04',
					duration_wd: 3,
					end_to_start: ['[[c.md]]'],
				},
				frontmatterLinks: [{ key: 'end_to_start', link: 'c.md' }],
			},
			'c.md': {
				frontmatter: {
					start_date: '2023-01-03',
					end_date: '2023-01-04',
					duration_wd: 2,
					end_to_start: ['[[d.md]]'],
				},
				frontmatterLinks: [{ key: 'end_to_start', link: 'd.md' }],
			},
			'd.md': {
				frontmatter: {
					start_date: '2023-01-04',
					end_date: '2023-01-04',
					duration_wd: 1,
					end_to_start: [],
				},
				frontmatterLinks: [],
			},
		};

		mockApp.vault.getMarkdownFiles.mockReturnValue(files);
		mockApp.metadataCache.getFileCache.mockImplementation(
			(file) => caches[file.path],
		);
		mockApp.metadataCache.getFirstLinkpathDest.mockImplementation(
			(link) => {
				return files.find((f) => f.path === link) || null;
			},
		);

		plugin.build_dependency_graph();
		const result = plugin.run_dag_test();
		expect(result).toBe(true);
		expect(plugin.dag_audit_results).toEqual([]);
	});

	it('should handle complex cyclic graph', () => {
		const files = [
			{ path: 'a.md' },
			{ path: 'b.md' },
			{ path: 'c.md' },
			{ path: 'd.md' },
		];
		const caches = {
			'a.md': {
				frontmatter: {
					start_date: '2023-01-01',
					end_date: '2023-01-05',
					duration_wd: 5,
					end_to_start: ['[[b.md]]'],
				},
				frontmatterLinks: [{ key: 'end_to_start', link: 'b.md' }],
			},
			'b.md': {
				frontmatter: {
					start_date: '2023-01-02',
					end_date: '2023-01-04',
					duration_wd: 3,
					end_to_start: ['[[c.md]]'],
				},
				frontmatterLinks: [{ key: 'end_to_start', link: 'c.md' }],
			},
			'c.md': {
				frontmatter: {
					start_date: '2023-01-03',
					end_date: '2023-01-04',
					duration_wd: 2,
					end_to_start: ['[[d.md]]'],
				},
				frontmatterLinks: [{ key: 'end_to_start', link: 'd.md' }],
			},
			'd.md': {
				frontmatter: {
					start_date: '2023-01-04',
					end_date: '2023-01-04',
					duration_wd: 1,
					end_to_start: ['[[a.md]]'],
				},
				frontmatterLinks: [{ key: 'end_to_start', link: 'a.md' }],
			},
		};

		mockApp.vault.getMarkdownFiles.mockReturnValue(files);
		mockApp.metadataCache.getFileCache.mockImplementation(
			(file) => caches[file.path],
		);
		mockApp.metadataCache.getFirstLinkpathDest.mockImplementation(
			(link) => {
				return files.find((f) => f.path === link) || null;
			},
		);

		plugin.build_dependency_graph();
		const result = plugin.run_dag_test();
		expect(result).toBe(false);
		expect(plugin.dag_audit_results).toEqual([
			'a.md > b.md > c.md > d.md > a.md',
		]);
	});
});

export {};
