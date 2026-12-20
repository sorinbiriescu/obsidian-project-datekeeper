export class Editor {};
export class MarkdownView {};
export class MarkdownFileInfo { };
export class ItemView {}

// obsidian.ts
export class Modal {}
export class Notice {}
export class Plugin {
	loadData() {}
	saveData() {}
	addRibbonIcon() {
	return {
	    addClass: () => {}
	};
	}
	addStatusBarItem() {
	return {
	    setText: () => {}
	};
	}
	addCommand() {}
	addSettingTab() {}
	registerDomEvent() {}
	registerInterval() { }
	registerEvent() { }

	public app = {
		workspace: {
			onLayoutReady: jest.fn((callback) => {
				return { unsubscribe: jest.fn() };
			}),
		},
		metadataCache: {
			getCachedFiles: jest.fn((callback) => {
				return { unsubscribe: jest.fn() };
			}),
			on: jest.fn((callback) => {
				return { unsubscribe: jest.fn() };
			}),
		},
		vault: {
			on: jest.fn((callback) => {
				return { unsubscribe: jest.fn() };
			}),
		}
	};
}
export class PluginSettingTab {}
export class Setting { }
// mocking these classes is not necessary. They're part of the import but only accessed as types, which should work out of the box.
// export class App {}
// export class MarkdownView {}
// export class Editor {}
