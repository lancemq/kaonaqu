// 地区前缀版高校详情（/{region}/universities/[slug]）。
// 高校库是全国维度数据，规范地址是 /universities/[slug]。但全站地区选择器的语义是
// 「换地区、保留当前频道/当前页」——在高校页选苏州时 RegionSelector 会把详情页路径
// 改写成 /suzhou/universities/[slug]。这里 re-export 全局详情页保证该路径不 404，
// 全局页据 params.region 派生 basePath 让面包屑/推荐链接留在当前前缀下；
// canonical 始终指向 /universities/[slug]（全局页内硬编码），地区副本不进 sitemap。
import UniversityDetailPage, { generateMetadata } from '../../../universities/[slug]/page';

export { generateMetadata };
export default UniversityDetailPage;
