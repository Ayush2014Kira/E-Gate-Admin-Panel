import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Alert, App, Button, Card, Segmented, Table, Tag, Tooltip } from "antd";
import api, { errorMessage, invoiceHref } from "../api";
import { formatDay } from "../components/plan";

// Online plan payments (Razorpay) made from company dashboards. Paying applies the plan by itself and
// issues a GST invoice; a payment whose plan could not be applied (e.g. the plan was turned off) can be
// applied again from here, or refunded in the Razorpay dashboard.

const rupees = (paise) => `₹${(Number(paise || 0) / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const monthsText = (n) => (n === 12 ? "1 year" : `${n} month${n === 1 ? "" : "s"}`);

const statusOf = (p) => {
  if (p.disputedAt) return { color: "volcano", label: "Disputed (chargeback)" };
  if (p.refundedAmount >= p.amount && p.amount > 0) return { color: "purple", label: "Refunded" };
  if (p.refundedAmount > 0) return { color: "purple", label: `Partly refunded (${rupees(p.refundedAmount)})` };
  if (p.status === "paid" && !p.applied) return { color: "red", label: "Paid, plan not applied" };
  if (p.status === "paid") return { color: "green", label: "Paid" };
  if (p.failReason) return { color: "orange", label: "Failed attempt" };
  return { color: "default", label: "Not paid" };
};

const Payments = () => {
  const { message } = App.useApp();
  const [params] = useSearchParams();
  const companyId = params.get("companyId") || undefined;
  const [status, setStatus] = useState("paid");
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);
  const [busyId, setBusyId] = useState(null);

  // Only the latest request fills the page: a slow answer for an earlier filter is dropped
  const requestNo = useRef(0);
  const load = useCallback(() => {
    const mine = ++requestNo.current;
    setRows(null);
    api
      .payments({ ...(status === "all" ? {} : { status }), ...(companyId ? { companyId } : {}) })
      .then((list) => {
        if (mine !== requestNo.current) return;
        setRows(list);
        setError(null);
      })
      .catch((err) => {
        if (mine !== requestNo.current) return;
        setRows([]);
        setError(errorMessage(err));
      });
  }, [status, companyId]);
  useEffect(load, [load]);

  const apply = async (p) => {
    setBusyId(p._id);
    try {
      await api.applyPayment(p._id);
      message.success("Plan applied. The company sees it right away.");
      load();
    } catch (err) {
      message.error(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const columns = [
    {
      title: "Company",
      width: 180,
      render: (_, r) =>
        r.company ? <Link to={`/companies/${r.companyId}`}>{r.company.companyName}</Link> : <span className="muted">Deleted company</span>,
    },
    {
      title: "Plan",
      width: 220,
      render: (_, r) => (
        <>
          <div>
            {r.type === "renew" ? "Renew" : "Change to"} {r.planName}, {monthsText(r.months)}
          </div>
          <div className="muted">
            {r.startWhen === "afterCurrent" ? "after the current plan" : "right away"}
            {r.paidByName ? ` · by ${r.paidByName}` : ""}
          </div>
        </>
      ),
    },
    {
      title: "Amount",
      width: 170,
      render: (_, r) => (
        <>
          <div><b>{rupees(r.amount)}</b></div>
          <div className="muted">
            {rupees(r.taxable)} + GST {rupees(r.cgst + r.sgst + r.igst)}
          </div>
        </>
      ),
    },
    {
      title: "Razorpay",
      width: 210,
      render: (_, r) => (
        <>
          <div className="muted" style={{ wordBreak: "break-all" }}>{r.razorpayPaymentId || r.razorpayOrderId}</div>
          {r.method && <div className="muted">{r.method}</div>}
          {r.failReason && r.status !== "paid" && <div className="muted">“{r.failReason}”</div>}
        </>
      ),
    },
    { title: "Date", width: 120, render: (_, r) => formatDay(r.paidAt || r.createdAt) },
    {
      title: "Invoice",
      width: 150,
      render: (_, r) =>
        r.invoicePath ? (
          <a href={invoiceHref(r.invoicePath)} target="_blank" rel="noopener noreferrer">
            {r.invoiceNumber}
          </a>
        ) : (
          <span className="muted">—</span>
        ),
    },
    {
      key: "status",
      title: "Status",
      width: 190,
      fixed: "right",
      render: (_, r) => {
        const s = statusOf(r);
        return (
          <>
            <Tag bordered={false} color={s.color}>{s.label}</Tag>
            {r.status === "paid" && !r.applied && (
              <>
                {r.applyError && <div className="muted">“{r.applyError}”</div>}
                <Tooltip title="Adds the plan period the company paid for">
                  <Button size="small" type="primary" style={{ marginTop: 8 }} loading={busyId === r._id} onClick={() => apply(r)}>
                    Apply plan
                  </Button>
                </Tooltip>
              </>
            )}
          </>
        );
      },
    },
  ];

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Payments</h1>
          <p className="muted">
            Online plan payments from company dashboards (Razorpay). Paying applies the plan and emails a GST invoice by itself.
            Refunds are done in the Razorpay dashboard.
          </p>
        </div>
      </div>
      <Card className="panel">
        {companyId && (
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 16 }}
            message={<>Showing one company. <Link to="/payments">Show all</Link></>}
          />
        )}
        <Segmented
          value={status}
          onChange={setStatus}
          style={{ marginBottom: 16 }}
          options={[
            { value: "paid", label: "Paid" },
            { value: "notApplied", label: "Plan not applied" },
            { value: "created", label: "Not paid" },
            { value: "all", label: "All" },
          ]}
        />
        {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} />}
        <Table
          rowKey="_id"
          loading={rows === null}
          columns={columns}
          dataSource={rows || []}
          scroll={{ x: 1240 }}
          locale={{ emptyText: "No payments" }}
          pagination={(rows?.length || 0) > 20 ? { pageSize: 20 } : false}
        />
      </Card>
    </>
  );
};

export default Payments;
