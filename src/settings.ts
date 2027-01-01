import { App, PluginSettingTab, SettingDefinitionItem } from 'obsidian';
import ProjectDatekeeper from './main';

export interface ProjectDatekeeperSettings {
	start_date_property: string;
	is_fixed_start_date_property: string;
	start_date_lag_property: string;
	end_date_property: string;
	duration_wd_property: string;
	duration_total_property: string;
	end_to_start_property: string;
	start_to_start_property: string;
	validation_tag: string;
	update_limit: number;
	responsible_property: string;
	is_milestone_property: string;
	calendar_folder: string;
	calendar_file: string | null;
	calendar_file_date_col_name: string;
	calendar_file_date_format: string;
	calendar_file_person_col_name: string;
	calendar_file_description_col_name: string;
	is_monday_working: boolean;
	is_tuesday_working: boolean;
	is_wednesday_working: boolean;
	is_thursday_working: boolean;
	is_friday_working: boolean;
	is_saturday_working: boolean;
	is_sunday_working: boolean;
}

export const DEFAULT_SETTINGS: ProjectDatekeeperSettings = {
	start_date_property: 'start_date',
	is_fixed_start_date_property: 'fixed_start_date',
	start_date_lag_property: 'start_date_lag',
	end_date_property: 'end_date',
	duration_wd_property: 'duration_wd',
	duration_total_property: 'duration_total',
	end_to_start_property: 'end_to_start',
	start_to_start_property: 'start_to_start',
	validation_tag: 'project_phase',
	update_limit: 0,
	responsible_property: 'responsible',
	is_milestone_property: 'is_milestone',
	calendar_folder: 'CALENDARS',
	calendar_file: null,
	calendar_file_date_col_name: 'DATE',
	calendar_file_date_format: 'DD/MM/YYYY',
	calendar_file_person_col_name: 'PERSON',
	calendar_file_description_col_name: 'DESCRIPTION',
	is_monday_working: true,
	is_tuesday_working: true,
	is_wednesday_working: true,
	is_thursday_working: true,
	is_friday_working: true,
	is_saturday_working: true,
	is_sunday_working: true,
};

export class ProjectDatekeeperSettingsTab extends PluginSettingTab {
	plugin: ProjectDatekeeper;

	constructor(app: App, plugin: ProjectDatekeeper) {
		super(app, plugin);
		this.plugin = plugin;
	}

	getSettingDefinitions() {
		const validation_tag_setting: SettingDefinitionItem = {
			name: 'Validation tag',
			control: {
				type: 'text',
				key: 'validation_tag',
				placeholder: DEFAULT_SETTINGS.validation_tag,
			},
		};
		const start_date_setting: SettingDefinitionItem = {
			name: 'Start date property',
			control: {
				type: 'text',
				key: 'start_date_property',
				placeholder: DEFAULT_SETTINGS.start_date_property,
			},
		};
		const fixed_start_date_setting: SettingDefinitionItem = {
			name: 'Fixed start date property',
			control: {
				type: 'text',
				key: 'is_fixed_start_date_property',
				placeholder: DEFAULT_SETTINGS.is_fixed_start_date_property,
			},
		};
		const start_date_lag_setting: SettingDefinitionItem = {
			name: 'Start date lag property',
			control: {
				type: 'text',
				key: 'start_date_lag_property',
				placeholder: DEFAULT_SETTINGS.start_date_lag_property,
			},
		};
		const end_date_setting: SettingDefinitionItem = {
			name: 'End date property',
			control: {
				type: 'text',
				key: 'end_date_property',
				placeholder: DEFAULT_SETTINGS.end_date_property,
			},
		};
		const duration_wd_setting: SettingDefinitionItem = {
			name: 'Duration in work days property',
			control: {
				type: 'text',
				key: 'duration_wd_property',
				placeholder: DEFAULT_SETTINGS.duration_wd_property,
			},
		};
		const duration_total_setting: SettingDefinitionItem = {
			name: 'Duration in calendar days property',
			control: {
				type: 'text',
				key: 'duration_total_property',
				placeholder: DEFAULT_SETTINGS.duration_total_property,
			},
		};
		const end_to_start_setting: SettingDefinitionItem = {
			name: 'End-to-start property',
			control: {
				type: 'text',
				key: 'end_to_start_property',
				placeholder: DEFAULT_SETTINGS.end_to_start_property,
			},
		};
		const start_to_start_setting: SettingDefinitionItem = {
			name: 'Start-to-start property',
			control: {
				type: 'text',
				key: 'start_to_start_property',
				placeholder: DEFAULT_SETTINGS.start_to_start_property,
			},
		};
		const responsible_setting: SettingDefinitionItem = {
			name: 'Responsible property',
			control: {
				type: 'text',
				key: 'responsible_property',
				placeholder: DEFAULT_SETTINGS.responsible_property,
			},
		};
		const is_milestone_property: SettingDefinitionItem = {
			name: 'Milestone indicator',
			control: {
				type: 'text',
				key: 'is_milestone_property',
				placeholder: DEFAULT_SETTINGS.is_milestone_property,
			},
		};
		const update_limit_setting: SettingDefinitionItem = {
			name: 'Update limit (days)',
			control: {
				type: 'number',
				key: 'update_limit',
				min: 0,
				defaultValue: DEFAULT_SETTINGS.update_limit,
			},
		};
		const calendar_setting: SettingDefinitionItem = {
			name: 'Calendars folder',
			control: {
				type: 'folder',
				key: 'calendar_folder',
				includeRoot: true,
				placeholder: DEFAULT_SETTINGS.calendar_folder,
			},
		};
		const calendar_file_setting: SettingDefinitionItem = {
			name: 'Calendar file',
			control: {
				type: 'file',
				key: 'calendar_file',
				filter: (file) => file.extension === 'csv',
			},
		};
		const calendar_file_date_col_setting: SettingDefinitionItem = {
			name: 'Column name for date',
			control: {
				type: 'text',
				key: 'calendar_file_date_col_name',
				placeholder: DEFAULT_SETTINGS.calendar_file_date_col_name,
			},
		};
		const calendar_file_date_format_setting: SettingDefinitionItem = {
			name: 'Date format for date column',
			control: {
				type: 'text',
				key: 'calendar_file_date_format',
				placeholder: DEFAULT_SETTINGS.calendar_file_date_format,
			},
		};
		const calendar_file_person_col_setting: SettingDefinitionItem = {
			name: 'Column name for person',
			control: {
				type: 'text',
				key: 'calendar_file_person_col_name',
				placeholder: DEFAULT_SETTINGS.calendar_file_person_col_name,
			},
		};
		const calendar_file_description_col_setting: SettingDefinitionItem = {
			name: 'Column name for non-working day description',
			control: {
				type: 'text',
				key: 'calendar_file_description_col_name',
				placeholder:
					DEFAULT_SETTINGS.calendar_file_description_col_name,
			},
		};
		const is_monday_working_day_toggle: SettingDefinitionItem = {
			name: 'Monday',
			control: {
				type: 'toggle',
				key: 'is_monday_working',
			},
		};
		const is_tuesday_working_day_toggle: SettingDefinitionItem = {
			name: 'Tuesday',
			control: {
				type: 'toggle',
				key: 'is_tuesday_working',
			},
		};
		const is_wednesday_working_day_toggle: SettingDefinitionItem = {
			name: 'Wednesday',
			control: {
				type: 'toggle',
				key: 'is_wednesday_working',
			},
		};
		const is_thursday_working_day_toggle: SettingDefinitionItem = {
			name: 'Thursday',
			control: {
				type: 'toggle',
				key: 'is_thursday_working',
			},
		};
		const is_friday_working_day_toggle: SettingDefinitionItem = {
			name: 'Friday',
			control: {
				type: 'toggle',
				key: 'is_friday_working',
			},
		};
		const is_saturday_working_day_toggle: SettingDefinitionItem = {
			name: 'Saturday',
			control: {
				type: 'toggle',
				key: 'is_saturday_working',
			},
		};
		const is_sunday_working_day_toggle: SettingDefinitionItem = {
			name: 'Sunday',
			control: {
				type: 'toggle',
				key: 'is_sunday_working',
			},
		};
		const settings: SettingDefinitionItem[] = [
			validation_tag_setting,
			start_date_setting,
			fixed_start_date_setting,
			start_date_lag_setting,
			end_date_setting,
			duration_wd_setting,
			duration_total_setting,
			end_to_start_setting,
			start_to_start_setting,
			responsible_setting,
			is_milestone_property,
			update_limit_setting,
			calendar_setting,
			calendar_file_setting,
			calendar_file_date_col_setting,
			calendar_file_date_format_setting,
			calendar_file_person_col_setting,
			calendar_file_description_col_setting,
			is_monday_working_day_toggle,
			is_tuesday_working_day_toggle,
			is_wednesday_working_day_toggle,
			is_thursday_working_day_toggle,
			is_friday_working_day_toggle,
			is_saturday_working_day_toggle,
			is_sunday_working_day_toggle,
		];
		return settings;
	}
}
