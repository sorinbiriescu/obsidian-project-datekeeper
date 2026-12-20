import { ItemView, WorkspaceLeaf } from 'obsidian';
import ProjectDatesUpdate from '../src/main';

export const PM_DATES_UPDATE_AUDIT_VIEW = 'pm-dates-audit-sidebar-view';

export class PMAuditSidebarView extends ItemView {
	private plugin: ProjectDatesUpdate;

	constructor(leaf: WorkspaceLeaf, plugin: ProjectDatesUpdate) {
		super(leaf);
		this.plugin = plugin;
	}

	getViewType() {
		return PM_DATES_UPDATE_AUDIT_VIEW;
	}

	getDisplayText() {
		return 'PM Dates audit';
	}

	async onOpen() {
		this.render_results();
	}

	async onClose() {
		// Nothing to clean up.
	}

	public render_results() {
		console.debug('Triggered sidebar update');
		const container = this.contentEl;
		container.empty();
		container.createEl('h5', { text: 'Audit results' });
		console.debug(
			'Current DAG audit results: ',
			this.plugin.dag_audit_results,
		);
		console.debug(
			'Current dates audit results: ',
			this.plugin.dates_audit_results,
		);

		if (
			this.plugin.dag_audit_results &&
			this.plugin.dag_audit_results.length > 0
		) {
			container.createEl('h6', { text: 'Circular dependencies:' });
			container.createDiv({
				text: this.plugin.dag_audit_results[0],
			});
		}

		if (this.plugin.dates_audit_results.size > 0) {
			container.createEl('h6', { text: 'Incorrect dates:' });
			this.plugin.dates_audit_results.forEach(
				(audit_result_list, file_path, map) => {
					const file =
						this.plugin.app.metadataCache.getFirstLinkpathDest(
							file_path,
							'',
						);
					const link_text: string = app.metadataCache.fileToLinktext(
						file,
						'/',
					);
					console.debug('Audit link: ', file);
					const file_div = container.createDiv();
					const file_link = file_div.createEl('a', {
						text: link_text,
					});

					this.plugin.registerDomEvent(file_link, 'click', () => {
						console.debug('Link clicked');
						this.plugin.app.workspace.iterateTabs();
						this.plugin.app.workspace.openLinkText(
							link_text,
							file.path,
							'tab',
						);
					});

					for (const audit_result of audit_result_list) {
						const results_table = container.createEl('table');
						const table_body = results_table.createEl('tbody');

						const table_entity_row = table_body.createEl('tr');
						table_entity_row.createEl('th', {
							scope: 'row',
							text: 'Changed entity ',
							align: 'right',
						});
						table_entity_row.createEl('td', {
							text: audit_result.change_entity,
						});

						const table_current_value_row =
							table_body.createEl('tr');
						table_current_value_row.createEl('th', {
							scope: 'row',
							text: 'Current ',
							align: 'right',
						});
						table_current_value_row.createEl('td', {
							text: audit_result.current_value,
						});

						const table_changed_value_row =
							table_body.createEl('tr');
						table_changed_value_row.createEl('th', {
							scope: 'row',
							text: 'Expected ',
							align: 'right',
						});
						table_changed_value_row.createEl('td', {
							text: audit_result.updated_value,
						});
						container.createEl('p');
					}

					container.createEl('hr');
				},
			);
		}
	}
}
