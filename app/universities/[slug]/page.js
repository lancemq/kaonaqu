// 高校详情页：/universities/[slug]（全局规范地址）+ /{region}/universities/[slug]（地区副本）。
// **样式完全复用学校频道详情皮肤**：页面结构/类名对齐 app/[region]/schools/[id]/page.js
// （school-pencil-* 骨架），data-page 输出 "schools"，由 schools-detail.css 原样接管。
// 地区副本由 app/[region]/universities/[slug]/page.js re-export 本页：换城市时 RegionSelector
// 会把详情页路径带上城市前缀，故此处据 params.region 派生 basePath 让面包屑/推荐链接留在
// 当前前缀下（导航里的新闻/中学继续跟随所选地区）；canonical 始终指向全局规范地址。
// ISR 1 天；区块：面包屑 / chip 行+指标 header / content blocks（BlockRenderer）/
// 学科评估 / 分省录取表 / 侧栏（基本信息卡 + 同省推荐）。
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createRequire } from 'module';
import { renderBlocks } from '../../../components/BlockRenderer';
import { RegionSelector } from '../../../components/region-selector';
import { SiteMenuLinks } from '../../../components/site-menu';
import '../../../styles/channels/schools.css';
import '../../../styles/pages/schools-detail.css';

const require = createRequire(import.meta.url);
const { getUniversityBySlug, loadUniversitiesList } = require('../../../shared/university-store');

export const revalidate = 86400;

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://kaonaqu.cn';

const RATING_ORDER = ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-'];

// 地区副本（params.region）只影响站内链接前缀；canonical/OG 始终指向全局规范地址。
export async function generateMetadata({ params }) {
  const { slug } = await params;
  const decoded = decodeURIComponent(slug);
  const u = await getUniversityBySlug(decoded);
  if (!u) return { title: '高校详情 | 考哪去' };
  const tagText = (u.tags || []).join('/');
  const canonical = `/universities/${encodeURIComponent(u.slug)}`;
  return {
    title: `${u.name}${tagText ? `（${tagText}）` : ''} - 概况/学科/录取 | 考哪去高校库`,
    description: `${u.name}，位于${u.province}${u.city ? u.city : ''}的${u.nature || ''}${u.isUndergrad ? '本科' : '专科'}院校${tagText ? `，${tagText}` : ''}。查看学校概览、学科实力与分省录取数据。`,
    keywords: [u.name, ...(u.aliases || []), u.province, '大学', '录取分数', '学科评估'],
    alternates: { canonical },
    openGraph: { type: 'article', title: `${u.name} | 考哪去高校库`, url: `${SITE_URL}${canonical}` }
  };
}

// 分省录取表：按 省份→年份 倒序 组装行
function groupScoreLines(lines) {
  const byProvince = new Map();
  for (const l of Array.isArray(lines) ? lines : []) {
    const p = l.province || '未知';
    if (!byProvince.has(p)) byProvince.set(p, []);
    byProvince.get(p).push(l);
  }
  for (const [p, arr] of byProvince) {
    arr.sort((a, b) => Number(b.year) - Number(a.year) || String(a.batch || '').localeCompare(String(b.batch || '')));
  }
  return [...byProvince.entries()];
}

// 培养质量（outcome_stats）：指标中文标签 + 百分比格式化；口径见 docs/university-outcome-schema.md
const OUTCOME_METRIC_LABELS = {
  employmentRate: '毕业去向落实率',
  furtherStudyRate: '继续深造率',
  domesticRate: '国内深造率',
  overseasRate: '出国(境)深造率',
  directPhDRate: '直博比例'
};
function formatOutcomeRows(stats) {
  return (Array.isArray(stats) ? stats : [])
    .filter((o) => o && o.metrics && o.year)
    .sort((a, b) => Number(b.year) - Number(a.year))
    .map((o) => ({
      year: o.year,
      kind: o.kind || '就业质量',
      verified: !!o.verified,
      source: o.source || '',
      sourceUrl: o.sourceUrl || '',
      metrics: Object.entries(OUTCOME_METRIC_LABELS)
        .filter(([k]) => o.metrics[k] != null && Number.isFinite(Number(o.metrics[k])))
        .map(([k, label]) => ({ label, value: `${Number(o.metrics[k]).toFixed(2)}%` })),
      note: o.note || ''
    }));
}

export default async function UniversityDetailPage({ params }) {
  const routeParams = await params;
  const { slug } = routeParams;
  const regionSlug = typeof routeParams.region === 'string' ? routeParams.region : null;
  const basePath = regionSlug ? `/${regionSlug}/universities` : '/universities';
  const decoded = decodeURIComponent(slug);
  const u = await getUniversityBySlug(decoded);
  if (!u) notFound();

  const disciplines = (u.disciplines || [])
    .filter((d) => d && d.name)
    .sort((a, b) => RATING_ORDER.indexOf(a.rating || '') - RATING_ORDER.indexOf(b.rating || ''));

  const scoreGroups = groupScoreLines(u.scoreLines);
  const outcomeRows = formatOutcomeRows(u.outcomeStats);
  // 校史沿革：按年份升序，过滤无效节点；仅重点高校有数据时呈现
  const historyRows = (Array.isArray(u.history) ? u.history : [])
    .filter((h) => h && Number.isFinite(Number(h.year)) && h.event && typeof h.event === 'string')
    .sort((a, b) => Number(a.year) - Number(b.year));

  // 相关推荐：同省 + 高 tag 权重，排除自身
  const all = await loadUniversitiesList();
  const related = all
    .filter((x) => x.slug !== u.slug && x.province === u.province)
    .sort((a, b) => {
      const w = (t) => (t.tags || []).includes('双一流') ? 2 : (t.tags || []).length;
      return w(b) - w(a) || String(a.name).localeCompare(String(b.name), 'zh');
    })
    .slice(0, 6);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollegeOrUniversity',
    name: u.name,
    url: u.website || `${SITE_URL}/universities/${encodeURIComponent(u.slug)}`,
    address: {
      '@type': 'PostalAddress',
      addressRegion: u.province,
      addressLocality: u.city || undefined,
      streetAddress: u.address || undefined
    },
    ...(u.foundingYear ? { foundingDate: String(u.foundingYear) } : {}),
    ...(historyRows.length ? {
      subjectOf: {
        '@type': 'CreativeWork',
        name: `${u.name}校史沿革`,
        about: historyRows.map((h) => `${h.year}年：${h.event}`)
      }
    } : {})
  };

  // chip 行（对齐 school-pencil-chip-row 结构；chip-* 类为学校详情既有类，语义映射）
  const chipItems = [
    { type: 'stage', text: u.isUndergrad ? '本科' : '专科（高职）' },
    { type: 'ownership', text: u.nature || '高校' },
    { type: 'district', text: `${u.province}${u.city ? ` · ${u.city}` : ''}` },
    ...(u.affiliation ? [{ type: 'updated', text: `${u.affiliation}直属` }] : [])
  ].filter((x) => x.text);

  const headerStats = [
    [String((u.tags || []).length ? (u.tags || []).join('/') : (u.isUndergrad ? '本科' : '专科')), '层次标签'],
    [u.foundingYear ? String(u.foundingYear) : '—', '建校年份'],
    [u.moeCode || '—', '教育部标识码']
  ];

  const infoRows = [
    ['层次', u.isUndergrad ? '本科' : '专科（高职）'],
    ['性质', u.nature || '—'],
    ['隶属', u.affiliation || '—'],
    ['所在地', `${u.province}${u.city ? ` · ${u.city}` : ''}`],
    ['建校时间', u.foundingYear ? `${u.foundingYear} 年` : '—'],
    ['官网', u.website || '—'],
    ['地址', u.address || '—']
  ];

  return (
    <main className="school-detail-page is-pencil-school-detail">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <nav className="channel-nav" aria-label="顶部导航">
        <Link className="channel-brand" href="/" aria-label="考哪去首页"><strong>考哪去</strong><span>高校库</span></Link>
        <div className="channel-nav-links">
          <SiteMenuLinks active="universities" />
          <RegionSelector />
        </div>
      </nav>

      <nav className="school-pencil-breadcrumb" aria-label="面包屑">
        <Link href="/">首页</Link>
        <i aria-hidden="true">/</i>
        <Link href={basePath}>高校库</Link>
        <i aria-hidden="true">/</i>
        <Link href={`${basePath}?province=${encodeURIComponent(u.province)}`}>{u.province}</Link>
        <i aria-hidden="true">/</i>
        <span className="is-current">{u.name}</span>
      </nav>

      <header className="school-pencil-header" id="top">
        <div className="school-pencil-chip-row">
          {chipItems.map((item) => <span key={item.type} className={`chip-${item.type}`}>{item.text}</span>)}
        </div>
        <h1>{u.name}</h1>
        {u.aliases && u.aliases.length > 0 && (
          <p className="school-pencil-kicker">简称/曾用名：{u.aliases.join(' / ')}</p>
        )}
        <div className="school-pencil-stats" aria-label="高校关键指标">
          {headerStats.map(([value, label]) => (
            <article key={label}>
              <strong>{value}</strong>
              <span>{label}</span>
            </article>
          ))}
        </div>
      </header>

      <section className="school-pencil-body">
        <article className="school-pencil-main">
          {u.content && u.content.length > 0
            ? renderBlocks(u.content, { sectionClass: 'school-pencil-section' })
            : (
              <section className="school-pencil-section" aria-label="资料整理中">
                <h2>学校介绍</h2>
                <p>资料整理中。基本办学信息（层次/性质/隶属/所在地）已收录，详细介绍与学科数据陆续补齐。</p>
              </section>
            )}

          {historyRows.length > 0 && (
            <section className="school-pencil-section school-pencil-history" aria-label="校史沿革">
              <h2>校史沿革</h2>
              <ol className="school-pencil-history-list">
                {historyRows.map((h, i) => (
                  <li key={`${h.year}-${i}`} className="school-pencil-history-item">
                    <span className="school-pencil-history-year">{h.year}</span>
                    <div className="school-pencil-history-body">
                      <strong>{h.event}</strong>
                      {h.note && <p>{h.note}</p>}
                      {h.source && (
                        <p className="school-pencil-kicker">
                          来源：{h.sourceUrl
                            ? <a href={h.sourceUrl} target="_blank" rel="noopener noreferrer">{h.source}</a>
                            : h.source}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {disciplines.length > 0 && (
            <section className="school-pencil-section" aria-label="学科实力">
              <h2>学科实力（教育部第四轮学科评估）</h2>
              <div className="school-pencil-tags-list">
                {disciplines.map((d, i) => (
                  <span key={`${d.name}-${i}`} className="school-pencil-chipline">{d.rating} · {d.name}</span>
                ))}
              </div>
            </section>
          )}

          <section className="school-pencil-section school-pencil-score is-university" aria-label="录取数据">
            <h2>录取数据</h2>
            {scoreGroups.length === 0 ? (
              <p className="school-pencil-score-empty">分省录取分数线整理中，优先补齐双一流高校（上海/江苏）数据。</p>
            ) : (
              <div className="school-pencil-uascore-groups">
                {scoreGroups.map(([province, rows]) => (
                  <div key={province} className="school-pencil-uascore-group">
                    <h3 className="school-pencil-uascore-province">
                      <span className="school-pencil-uascore-pin" aria-hidden="true">◈</span>
                      {province}
                      <em>{rows.length} 条</em>
                    </h3>
                    <ol className="school-pencil-uascore-list">
                      {rows.map((r, i) => (
                        <li key={`${r.year}-${r.batch || ''}-${i}`} className="school-pencil-uascore-item">
                          <div className="school-pencil-uascore-year">
                            <strong>{r.year}</strong>
                            <span>年</span>
                          </div>
                          <div className="school-pencil-uascore-detail">
                            <div className="school-pencil-uascore-line">
                              <div className="school-pencil-uascore-value">
                                {r.note && /及以上|以上/.test(r.note) && <em className="school-pencil-uascore-ge">≥</em>}
                                <strong>{r.min != null ? r.min : '—'}</strong>
                                {r.min != null && <small>分</small>}
                              </div>
                              <div className="school-pencil-uascore-tags">
                                {r.track && <span>{r.track}</span>}
                                {r.batch && <span>{r.batch}</span>}
                                {r.minRank != null && <span className="is-rank">最低位次 {r.minRank}</span>}
                              </div>
                            </div>
                            {r.note && (
                              <details className="school-pencil-uascore-note">
                                <summary>录取说明</summary>
                                <p>{r.note}</p>
                              </details>
                            )}
                          </div>
                        </li>
                      ))}
                    </ol>
                  </div>
                ))}
              </div>
            )}
          </section>

          {outcomeRows.length > 0 && (
            <section className="school-pencil-section" aria-label="培养质量">
              <h2>培养质量（就业/深造）</h2>
              {outcomeRows.map((o, i) => (
                <div key={i} className="school-pencil-admission-block">
                  <h3>{o.year} 届 · {o.kind}{o.verified ? '（官方公布）' : '（媒体/第三方）'}</h3>
                  <div className="school-pencil-tags-list">
                    {o.metrics.map((m) => (
                      <span key={m.label} className="school-pencil-chipline">{m.label} {m.value}</span>
                    ))}
                  </div>
                  {o.note && <p>{o.note}</p>}
                  {o.source && (
                    <p className="school-pencil-kicker">
                      来源：{o.sourceUrl
                        ? <a href={o.sourceUrl} target="_blank" rel="noopener noreferrer">{o.source}</a>
                        : o.source}
                    </p>
                  )}
                </div>
              ))}
            </section>
          )}
        </article>

        <aside className="school-pencil-sidebar">
          <div className="school-pencil-card">
            <h2>基本信息</h2>
            <div className="school-pencil-rows">
              {infoRows.map(([k, v]) => (
                <div key={k} className="school-pencil-row">
                  <span>{k}</span>
                  <b>{v || '—'}</b>
                </div>
              ))}
            </div>
          </div>

          {related.length > 0 && (
            <div className="school-pencil-card">
              <h2>{u.province}其他高校</h2>
              <div className="school-pencil-rows">
                {related.map((x) => (
                  <div key={x.slug} className="school-pencil-row">
                    <span>{(x.tags || []).join('/') || (x.isUndergrad ? '本科' : '专科')}</span>
                    <b><Link href={`${basePath}/${encodeURIComponent(x.slug)}`}>{x.name}</Link></b>
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>
      </section>

      <div className="channel-color-bar" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span></div>
      <footer className="channel-footer">
        <div><strong>考哪去</strong><span>高校知识库</span></div>
        <nav aria-label="页脚导航">
          <SiteMenuLinks />
        </nav>
        <p>© 2026 考哪去 · <a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer">沪ICP备2026057418号-2</a></p>
      </footer>
    </main>
  );
}
