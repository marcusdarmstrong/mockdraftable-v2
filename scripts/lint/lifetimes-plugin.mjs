// oxlint's jsPlugins expect a module whose default export is the plugin;
// @lifetimes/eslint-plugin's default export is { plugin, configs }.
import lifetimes from '@lifetimes/eslint-plugin';

export default lifetimes.plugin;
