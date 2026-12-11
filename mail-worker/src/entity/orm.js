import { drizzle } from 'drizzle-orm/d1';

export default function orm(c) {
	// .dev.vars 和控制台文本变量传入的是字符串，Drizzle 只接受布尔值或 Logger 实例。
	return drizzle(c.env.db, { logger: c.env.orm_log === true || c.env.orm_log === 'true' });
}
