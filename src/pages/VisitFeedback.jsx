import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Alert, App, Card, Col, DatePicker, Empty, Input, Rate, Row, Select, Switch, Table, Tag, Tooltip } from "antd";
import { CommentOutlined, PercentageOutlined, StarFilled, WarningOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import api, { errorMessage } from "../api";

// How visitors rate the VizyGate check-in / check-out, asked when they check out themselves on their
// phone (never when the guard checks them out). Only the VizyGate team
// sees these; company dashboards have no way to read them. Each company can be switched off here (or
// on its company page), which stops asking its visitors.

const RATING_FILTERS = [
  { value: "", label: "All ratings" },
  { value: "low", label: "Low (1–2 stars)" },
  ...[5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: `${n} star${n > 1 ? "s" : ""}` })),
];
const fmt = (v) => (v ? dayjs(v).format("DD MMM YYYY, h:mm A") : "—");

const VisitFeedback = () => {
  const { message } = App.useApp();
  const [params, setParams] = useSearchParams();
  const companyId = params.get("companyId") || "";
  const rating = params.get("rating") || "";
  const tag = params.get("tag") || "";
  const from = params.get("from") || "";
  const to = params.get("to") || "";
  const search = params.get("search") || "";
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [knownCompanies, setKnownCompanies] = useState([]);
  const [switching, setSwitching] = useState(null);

  // One place for every filter, kept in the URL so a company page can link straight to its ratings
  const setFilter = (changes) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true });
  };

  // Only the latest request fills the page: a slow answer for an earlier filter is dropped
  const requestNo = useRef(0);
  const load = useCallback(() => {
    const mine = ++requestNo.current;
    setLoading(true);
    const query = Object.fromEntries(Object.entries({ companyId, rating, tag, from, to, search }).filter(([, v]) => v));
    api
      .visitFeedback(query)
      .then((res) => {
        if (mine !== requestNo.current) return;
        setResult(res);
        setError(null);
        // Remember every company seen so the company picker keeps its options while one is picked
        setKnownCompanies((old) => {
          const map = new Map(old.map((c) => [c._id, c.companyName]));
          for (const c of res.summary.companies) map.set(c._id, c.companyName);
          return [...map].map(([_id, companyName]) => ({ _id, companyName }));
        });
      })
      .catch((err) => mine === requestNo.current && setError(errorMessage(err)))
      .finally(() => mine === requestNo.current && setLoading(false));
  }, [companyId, rating, tag, from, to, search]);
  useEffect(load, [load]);

  const toggle = async (company, enabled) => {
    setSwitching(company._id);
    try {
      await api.setCompanyVisitFeedback(company._id, enabled);
      message.success(enabled ? `${company.companyName}: visitors will be asked to rate` : `${company.companyName}: visitors are no longer asked`);
      setResult((r) => ({
        ...r,
        summary: {
          ...r.summary,
          companies: r.summary.companies.map((c) => (c._id === company._id ? { ...c, enabled } : c)),
        },
      }));
    } catch (err) {
      message.error(errorMessage(err));
    } finally {
      setSwitching(null);
    }
  };

  const tagLabels = useMemo(() => Object.fromEntries((result?.tagOptions || []).map((t) => [t.key, t])), [result]);
  const summary = result?.summary;
  const maxDist = summary ? Math.max(1, ...Object.values(summary.distribution)) : 1;

  const tiles = summary && [
    {
      label: "Average rating",
      value: summary.avgRating != null ? `${summary.avgRating} / 5` : "—",
      icon: <StarFilled />,
      tint: "#fef3c7",
      color: "#b45309",
    },
    { label: `Ratings (of ${summary.asked} asked)`, value: summary.given, icon: <CommentOutlined />, tint: "#e0f2fe", color: "#0369a1" },
    {
      label: "Response rate",
      value: summary.responseRate != null ? `${summary.responseRate}%` : "—",
      icon: <PercentageOutlined />,
      tint: "#dcfce7",
      color: "#15803d",
    },
    { label: "Low ratings (1–2)", value: summary.low, icon: <WarningOutlined />, tint: "#fee2e2", color: "#b91c1c" },
  ];

  const companyOptions = [
    { value: "", label: "All companies" },
    ...knownCompanies.map((c) => ({ value: String(c._id), label: c.companyName })),
  ];

  const companyColumns = [
    {
      title: "Company",
      render: (_, c) => (
        <a onClick={() => setFilter({ companyId: String(c._id) })} title="Show only this company's ratings">
          {c.companyName}
        </a>
      ),
    },
    { title: "Asked", dataIndex: "asked", width: 80, align: "right" },
    { title: "Rated", dataIndex: "given", width: 80, align: "right" },
    {
      title: "Average",
      dataIndex: "avg",
      width: 100,
      align: "right",
      render: (v) => (v != null ? <b>{v} ★</b> : <span className="muted">—</span>),
    },
    {
      title: "Low",
      dataIndex: "low",
      width: 70,
      align: "right",
      render: (v) => (v ? <span style={{ color: "#b91c1c", fontWeight: 600 }}>{v}</span> : 0),
    },
    {
      title: (
        <Tooltip title="Off: this company's visitors are not asked to rate after check-out">
          Ask visitors
        </Tooltip>
      ),
      width: 120,
      render: (_, c) => (
        <Switch
          size="small"
          checked={c.enabled}
          loading={switching === c._id}
          onChange={(on) => toggle(c, on)}
          checkedChildren="On"
          unCheckedChildren="Off"
        />
      ),
    },
  ];

  const columns = [
    { title: "Rated on", dataIndex: "submittedAt", width: 170, render: fmt },
    {
      title: "Rating",
      dataIndex: "rating",
      width: 140,
      render: (v) => <Rate disabled value={v} style={{ fontSize: 14, color: v <= 2 ? "#ef4444" : undefined }} />,
    },
    {
      title: "Feedback",
      render: (_, r) => (
        <>
          {r.tags?.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginBottom: r.comment ? 6 : 0 }}>
              {r.tags.map((k) => (
                <Tag key={k} bordered={false} color={tagLabels[k]?.good ? "green" : "red"} style={{ margin: 0 }}>
                  {tagLabels[k]?.label || k}
                </Tag>
              ))}
            </div>
          )}
          {r.comment ? <div style={{ whiteSpace: "pre-wrap" }}>“{r.comment}”</div> : !r.tags?.length && <span className="muted">Stars only</span>}
        </>
      ),
    },
    {
      title: "Where",
      width: 220,
      render: (_, r) => (
        <>
          {r.companyId ? <Link to={`/companies/${r.companyId}`}>{r.companyName}</Link> : <span className="muted">Deleted company</span>}
          {r.officeName && <div className="muted">{r.officeName}</div>}
        </>
      ),
    },
    {
      title: "Visitor",
      dataIndex: "visitorName",
      width: 150,
      render: (v, r) => (
        <>
          {v || "—"}
          <div className="muted">Out {fmt(r.checkOut)}</div>
        </>
      ),
    },
  ];

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Visitor feedback</h1>
          <p>
            How visitors rate the VizyGate check-in and check-out. Asked only when visitors check out themselves on
            their phone, not when the guard checks them out. Only the VizyGate team sees this; companies never do.
          </p>
        </div>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
        <Select
          style={{ width: 220 }}
          value={companyId}
          options={companyOptions}
          showSearch
          optionFilterProp="label"
          onChange={(v) => setFilter({ companyId: v })}
        />
        <Select style={{ width: 160 }} value={rating} options={RATING_FILTERS} onChange={(v) => setFilter({ rating: v })} />
        <Select
          style={{ width: 200 }}
          value={tag}
          onChange={(v) => setFilter({ tag: v })}
          options={[{ value: "", label: "Any quick pick" }, ...(result?.tagOptions || []).map((t) => ({ value: t.key, label: t.label }))]}
        />
        <DatePicker.RangePicker
          value={from || to ? [from ? dayjs(from) : null, to ? dayjs(to) : null] : null}
          format="DD MMM YYYY"
          allowEmpty={[true, true]}
          onChange={(range) =>
            setFilter({ from: range?.[0]?.format("YYYY-MM-DD") || "", to: range?.[1]?.format("YYYY-MM-DD") || "" })
          }
        />
        <Input.Search
          key={search}
          style={{ width: 220 }}
          defaultValue={search}
          allowClear
          placeholder="Visitor name or comment"
          onSearch={(v) => setFilter({ search: v.trim() })}
        />
      </div>

      {error && <Alert type="error" message={error} showIcon style={{ marginBottom: 16 }} />}

      {summary && (
        <>
          <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
            {tiles.map((t) => (
              <Col xs={12} lg={6} key={t.label}>
                <Card className="panel">
                  <div className="mini-stat">
                    <div className="stat-icon" style={{ background: t.tint, color: t.color }}>
                      {t.icon}
                    </div>
                    <div>
                      <div className="stat-value">{t.value}</div>
                      <div className="stat-label">{t.label}</div>
                    </div>
                  </div>
                </Card>
              </Col>
            ))}
          </Row>

          <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
            <Col xs={24} lg={8}>
              <Card className="panel" title="Stars" style={{ height: "100%" }}>
                {[5, 4, 3, 2, 1].map((n) => {
                  const count = summary.distribution[n] || 0;
                  return (
                    <a
                      key={n}
                      className="vf-bar"
                      onClick={() => setFilter({ rating: rating === String(n) ? "" : String(n) })}
                      title={`Show ${n}-star ratings`}
                    >
                      <span className="vf-bar__label">{n} ★</span>
                      <span className="vf-bar__track">
                        <span
                          className="vf-bar__fill"
                          style={{ width: `${(count / maxDist) * 100}%`, background: n <= 2 ? "#ef4444" : n === 3 ? "#f59e0b" : "#0891b2" }}
                        />
                      </span>
                      <span className="vf-bar__count">{count}</span>
                    </a>
                  );
                })}
              </Card>
            </Col>
            <Col xs={24} lg={16}>
              <Card className="panel" title="What visitors picked" style={{ height: "100%" }}>
                {summary.tags.length ? (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    {summary.tags.map((t) => (
                      <Tag
                        key={t.key}
                        color={tag === t.key ? (t.good ? "green-inverse" : "red-inverse") : t.good ? "green" : "red"}
                        style={{ cursor: "pointer", padding: "3px 10px", fontSize: 13, margin: 0 }}
                        onClick={() => setFilter({ tag: tag === t.key ? "" : t.key })}
                      >
                        {t.label} <b style={{ marginLeft: 4 }}>{t.count}</b>
                      </Tag>
                    ))}
                  </div>
                ) : (
                  <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No quick picks yet" />
                )}
              </Card>
            </Col>
          </Row>

          <Card className="panel" title="By company" style={{ marginBottom: 16 }}>
            <Table
              rowKey="_id"
              size="small"
              columns={companyColumns}
              dataSource={summary.companies}
              pagination={summary.companies.length > 10 ? { pageSize: 10 } : false}
              scroll={{ x: 620 }}
              locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No visitor has been asked yet" /> }}
            />
            <div className="muted" style={{ marginTop: 8, fontSize: 12 }}>
              A company with no self check-outs yet is not listed; switch it on or off from its company page.
            </div>
          </Card>
        </>
      )}

      <Card className="panel" title={result ? `Ratings (${result.items.length}${result.items.length === 500 ? "+" : ""})` : "Ratings"}>
        <Table
          rowKey="_id"
          loading={loading}
          columns={columns}
          dataSource={result?.items || []}
          pagination={{ pageSize: 20, hideOnSinglePage: true }}
          scroll={{ x: 900 }}
          locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No ratings match" /> }}
        />
      </Card>
    </>
  );
};

export default VisitFeedback;
