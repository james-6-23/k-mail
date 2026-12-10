import BizError from '../error/biz-error';
import { t } from '../i18n/i18n';
import settingService from './setting-service';
import { MAX_PROVIDERS, hostOf, normalizeBaseUrl, parseProviders } from '../utils/translate-utils';

const maskKey = key => (key ? `${key.slice(0, 6)}******` : '');

const newId = () => crypto.randomUUID().replace(/-/g, '').slice(0, 12);

// 翻译服务列表整体存在 setting.translate_providers（JSON）；密钥只在后端保存，返回给前端时脱敏
const translateProviderService = {

	async current(c) {
		return parseProviders((await settingService.query(c)).translateProviders);
	},

	async persist(c, list) {
		await c.env.db.prepare('UPDATE setting SET translate_providers = ?').bind(JSON.stringify(list)).run();
		await settingService.refresh(c);
		return list.map(item => ({ ...item, apiKey: maskKey(item.apiKey) }));
	},

	find(list, id) {
		const index = list.findIndex(item => item.id === String(id ?? ''));
		if (index === -1) throw new BizError(t('translateProviderNotExist'));
		return index;
	},

	/** 新增或编辑；编辑时密钥留空表示不变 */
	async save(c, params = {}) {
		const list = await this.current(c);
		const baseUrl = normalizeBaseUrl(params.baseUrl);
		if (!baseUrl) throw new BizError(t('translateBaseUrlRequired'));
		const model = String(params.model ?? '').trim();
		if (!model) throw new BizError(t('translateModelRequired'));
		const name = String(params.name ?? '').trim().slice(0, 40) || hostOf(baseUrl);
		const apiKey = String(params.apiKey ?? '').trim();
		const enabled = params.enabled !== false;

		if (params.id) {
			const index = this.find(list, params.id);
			const old = list[index];
			list[index] = { ...old, name, baseUrl, model, enabled, apiKey: apiKey || old.apiKey };
		} else {
			if (list.length >= MAX_PROVIDERS) throw new BizError(t('translateProviderLimit', { msg: MAX_PROVIDERS }));
			list.push({ id: newId(), name, baseUrl, apiKey, model, enabled });
		}
		return this.persist(c, list);
	},

	async toggle(c, params = {}) {
		const list = await this.current(c);
		const index = this.find(list, params.id);
		list[index] = { ...list[index], enabled: !!params.enabled };
		return this.persist(c, list);
	},

	async remove(c, params = {}) {
		const list = await this.current(c);
		list.splice(this.find(list, params.id), 1);
		return this.persist(c, list);
	},

	/** ids 为新的完整顺序；没列出的项保持原相对顺序放在最后 */
	async sort(c, params = {}) {
		const list = await this.current(c);
		const ids = Array.isArray(params.ids) ? params.ids.map(String) : [];
		const rank = id => {
			const index = ids.indexOf(id);
			return index === -1 ? ids.length : index;
		};
		const sorted = list
			.map((item, index) => ({ item, index }))
			.sort((a, b) => rank(a.item.id) - rank(b.item.id) || a.index - b.index)
			.map(entry => entry.item);
		return this.persist(c, sorted);
	}
};

export default translateProviderService;
