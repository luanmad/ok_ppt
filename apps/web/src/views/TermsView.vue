<template>
  <div class="terms container">
    <header class="terms-hero">
      <span class="terms-badge">TERMS &amp; RULES</span>
      <h1>资料使用说明</h1>
      <p>注册或使用本站前，请先阅读本说明。它同时约定了账号、会员、积分、下载和资料使用的规则。</p>
      <div class="terms-meta">
        <span>适用站点：{{ site.settings?.siteName || 'OK PPT 职业规划资料站' }}</span>
        <span>更新日期：2026-12-03</span>
      </div>
    </header>

    <div class="terms-layout">
      <aside class="terms-toc">
        <strong>目录</strong>
        <RouterLink v-for="s in sections" :key="s.id" :to="{ path: '/terms', hash: `#${s.id}` }">{{ s.title }}</RouterLink>
      </aside>

      <article class="terms-body">
        <section id="scope">
          <h2>一、适用范围</h2>
          <p>本说明适用于本站提供的资料浏览、分页预览、账号注册、积分获取与消耗、原件下载等全部功能。继续注册或使用本站，即视为你已阅读并同意本说明。</p>
        </section>

        <section id="account">
          <h2>二、账号与登录</h2>
          <ul>
            <li>注册需提供邮箱、手机号、昵称和密码；邮箱与手机号用于登录、找回密码和必要的安全通知。</li>
            <li>昵称需为 2–20 位中文、字母、数字、下划线或短横线，且全站唯一。</li>
            <li>密码使用 bcrypt 加密存储，本站不保存明文；请勿与他人共用账号。</li>
            <li>如登录邮箱无法收信（例如超管使用本地占位邮箱），账号可绑定一个真实备用邮箱；找回密码时验证码会发到该备用邮箱，页面会提示你打开对应邮箱查看。</li>
            <li>连续多次密码错误会临时锁定账号；异常批量注册、爬取、盗链等行为会被限制或封禁。</li>
          </ul>
        </section>

        <section id="membership">
          <h2>三、会员与权限</h2>
          <div class="terms-table">
            <div class="tr th"><span>身份</span><span>预览</span><span>下载</span><span>配额</span></div>
            <div class="tr"><span>游客</span><span>列表与详情可见封面图</span><span>不可下载</span><span>不适用</span></div>
            <div class="tr"><span>普通会员</span><span>可逐页预览（受全站页数限制）</span><span>按积分扣费</span><span>计日/月额度</span></div>
            <div class="tr"><span>VIP 会员</span><span>同普通会员</span><span>免积分，可批量下载</span><span>仍计额度</span></div>
            <div class="tr"><span>超级管理员</span><span>同会员</span><span>免积分</span><span>完全豁免</span></div>
          </div>
          <p>VIP 由管理员人工发放，到期后自动回落为普通会员；站内没有自助购买入口。</p>
        </section>

        <section id="points">
          <h2>四、积分规则</h2>
          <ul>
            <li><b>获得：</b>注册赠送 {{ points.registerBonus ?? 30 }} 积分；邀请好友注册，双方按站点当前配置获得奖励；每日签到获得积分；推广期前 N 名注册可能额外赠送。</li>
            <li><b>消耗：</b>普通会员下载原件时按文件大小扣积分，默认每 1MB 消耗 1 积分，单次最低 0.1 积分，费用向下取整到 0.1。VIP 与超级管理员下载不扣积分。</li>
            <li><b>精度：</b>积分精确到 0.1，余额、流水和扣费展示一致。</li>
            <li><b>开关：</b>站点可临时关闭“下载扣积分”，关闭期间下载免费，但注册、邀请、签到等获取规则不变。</li>
            <li><b>流水：</b>每一笔积分变动都有记录，可在个人中心查看；积分不可提现、不可转让。</li>
          </ul>
        </section>

        <section id="quota">
          <h2>五、下载配额</h2>
          <ul>
            <li>默认每日 30 套、每月 100 套；具体数值以站点后台当前配置为准，0 表示不限。</li>
            <li>每成功下载一次计 1 套，同一资料重复下载同样计数。</li>
            <li>普通会员与 VIP 都占用配额，只有超级管理员豁免。</li>
            <li>额度用尽会暂时无法下载，次日或次月自动恢复；管理员可对异常账号冻结下载。</li>
          </ul>
        </section>

        <section id="license">
          <h2>六、资料使用许可</h2>
          <p>本站资料来自公开渠道整理，版权归原作者或权利人所有。本站仅提供学习与参考用途，不转让版权。</p>
          <p class="terms-allow"><b>允许：</b>个人学习、课程作业、求职准备、教学参考等非商业用途；下载后可按需修改个人信息与图表数据。</p>
          <div class="terms-deny">
            <p><b>禁止：</b></p>
            <ul>
              <li>转卖、付费代下载、打包出售或用于任何商业经营；</li>
              <li>二次分发、上传公开网盘、社群批量传播、去除水印或署名后发布；</li>
              <li>使用爬虫、脚本批量抓取预览图或原件，或绕过登录、积分、配额限制；</li>
              <li>冒充他人或机构发布、修改后用于误导性宣传。</li>
            </ul>
          </div>
          <p>如权利人认为某份资料侵犯其权益，请联系站点管理员，我们会在核实后及时下架。</p>
        </section>

        <section id="download">
          <h2>七、下载与时效</h2>
          <ul>
            <li>下载采用一次性令牌：链接 5 分钟内有效、仅可使用一次，并绑定当前账号。</li>
            <li>原件存放在站点私有目录，不通过公开直链提供。</li>
            <li>下载完成后请在 24 小时内自行删除，不要长期留存或另行传播。</li>
          </ul>
        </section>

        <section id="privacy">
          <h2>八、隐私与数据</h2>
          <ul>
            <li>本站仅收集完成注册与安全校验所必需的信息：邮箱、手机号、昵称、加密后的密码、登录时间与 IP、下载与积分流水。</li>
            <li>上述信息不会出售或提供给无关第三方，仅在依法配合监管或处理侵权投诉时使用。</li>
            <li>邮箱验证码 5 分钟内有效，连续错误会作废；请勿向他人透露验证码。</li>
          </ul>
        </section>

        <section id="disclaimer">
          <h2>九、免责声明</h2>
          <p>本站尽力保证资料可用与预览准确，但不对资料的完整性、时效性和适用性作保证。因使用资料产生的成绩、求职、竞赛等结果由使用者自行承担。因不可抗力、网络故障或第三方服务导致的暂停，本站不承担赔偿责任。</p>
        </section>

        <section id="contact">
          <h2>十、规则变更与联系</h2>
          <p>本站可能根据运营情况调整积分、配额、邀请和会员规则，调整后在页面公布即生效，请以最新页面为准。</p>
          <p>如对账号、积分、配额或资料版权有疑问，可通过页脚“联系我们”中的方式反馈；涉及侵权投诉，请附资料编号与权利证明，我们会尽快核实处理。</p>
        </section>

        <div class="terms-foot">
          <RouterLink to="/" class="pill primary">返回资源大厅</RouterLink>
          <RouterLink v-if="!auth.isLoggedIn" to="/login" class="pill soft">去登录 / 注册</RouterLink>
        </div>
      </article>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { useSiteStore } from '@/stores/site';
import { useAuthStore } from '@/stores/auth';

const site = useSiteStore();
const auth = useAuthStore();
const points = computed(() => site.settings?.points || ({} as any));

const sections = [
  { id: 'scope', title: '一、适用范围' },
  { id: 'account', title: '二、账号与登录' },
  { id: 'membership', title: '三、会员与权限' },
  { id: 'points', title: '四、积分规则' },
  { id: 'quota', title: '五、下载配额' },
  { id: 'license', title: '六、资料使用许可' },
  { id: 'download', title: '七、下载与时效' },
  { id: 'privacy', title: '八、隐私与数据' },
  { id: 'disclaimer', title: '九、免责声明' },
  { id: 'contact', title: '十、规则变更与联系' },
];

onMounted(() => {
  if (!site.settings?.siteName) site.fetch();
  if (!auth.loaded) auth.fetchMe();
});
</script>

<style scoped>
.terms {
  padding: 34px 20px 64px;
}
.terms-hero {
  position: relative;
  padding: 34px 36px;
  border-radius: 22px;
  background: linear-gradient(135deg, #0b3a86, #1f63c4 55%, #2f7fd8);
  color: #fff;
  overflow: hidden;
  box-shadow: 0 26px 60px -40px rgba(1, 22, 69, 0.8);
}
.terms-hero::after {
  content: '';
  position: absolute;
  right: -120px;
  top: -120px;
  width: 360px;
  height: 360px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.08);
}
.terms-badge {
  display: inline-block;
  padding: 5px 12px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.14);
  font-size: 11px;
  letter-spacing: 0.16em;
}
.terms-hero h1 {
  margin: 16px 0 10px;
  font-size: clamp(26px, 3vw, 36px);
  letter-spacing: -0.01em;
}
.terms-hero p {
  margin: 0;
  max-width: 720px;
  font-size: 14px;
  line-height: 1.8;
  color: rgba(255, 255, 255, 0.86);
}
.terms-meta {
  margin-top: 16px;
  display: flex;
  flex-wrap: wrap;
  gap: 8px 22px;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.72);
}
.terms-layout {
  margin-top: 28px;
  display: grid;
  grid-template-columns: 220px minmax(0, 1fr);
  gap: 28px;
  align-items: start;
}
.terms-toc {
  position: sticky;
  top: 92px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 18px 16px;
  border-radius: 16px;
  border: 1px solid rgba(230, 235, 242, 0.95);
  background: #fff;
}
.terms-toc strong {
  font-size: 13px;
  color: var(--brand-deep);
  margin-bottom: 4px;
}
.terms-toc a {
  font-size: 12.5px;
  color: var(--ink-3);
  padding: 5px 8px;
  border-radius: 8px;
  transition: background 0.18s ease, color 0.18s ease;
}
.terms-toc a:hover {
  background: var(--brand-softer, #eef4fd);
  color: var(--brand-deep);
}
.terms-body {
  background: #fff;
  border: 1px solid rgba(230, 235, 242, 0.95);
  border-radius: 20px;
  padding: 12px 38px 34px;
  box-shadow: 0 20px 50px -46px rgba(1, 22, 69, 0.6);
}
.terms-body section {
  padding: 24px 0 6px;
  border-bottom: 1px dashed var(--line, #eaf0f8);
  scroll-margin-top: 96px;
}
.terms-body section:last-of-type {
  border-bottom: 0;
}
h2 {
  margin: 0 0 12px;
  font-size: 18px;
  letter-spacing: -0.01em;
  color: var(--brand-deep, #0b3a86);
}
p,
li {
  font-size: 13.5px;
  line-height: 1.9;
  color: var(--ink-2, #3c5677);
}
p {
  margin: 0 0 10px;
}
ul {
  margin: 0 0 10px;
  padding-left: 20px;
}
li + li {
  margin-top: 4px;
}
.terms-allow {
  padding: 10px 14px;
  border-radius: 10px;
  background: #f1f8f2;
  border: 1px solid #d8ecdc;
}
.terms-deny {
  margin-top: 14px;
  padding: 10px 16px 12px;
  border-radius: 10px;
  background: #fff6f5;
  border: 1px solid #f6dcd8;
}
.terms-deny p {
  margin: 0 0 4px;
}
.terms-deny ul {
  margin: 0;
}
.terms-table {
  border: 1px solid var(--line, #eaf0f8);
  border-radius: 12px;
  overflow: hidden;
  margin: 10px 0 14px;
}
.tr {
  display: grid;
  grid-template-columns: 110px 1.4fr 1fr 100px;
  gap: 10px;
  padding: 11px 14px;
  font-size: 12.8px;
  color: var(--ink-2, #3c5677);
}
.tr + .tr {
  border-top: 1px solid var(--line, #eaf0f8);
}
.tr.th {
  background: var(--brand-softer, #eef4fd);
  font-weight: 700;
  color: var(--brand-deep, #0b3a86);
}
.terms-foot {
  display: flex;
  gap: 12px;
  justify-content: center;
  padding-top: 26px;
}
@media (max-width: 900px) {
  .terms-layout {
    grid-template-columns: 1fr;
  }
  .terms-toc {
    position: static;
    flex-direction: row;
    flex-wrap: wrap;
  }
  .terms-body {
    padding: 8px 20px 26px;
  }
  .tr {
    grid-template-columns: 84px 1.2fr 0.9fr 70px;
    font-size: 12px;
  }
}
</style>
