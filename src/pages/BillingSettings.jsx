import { useEffect, useMemo, useState } from "react";
import { Alert, App, Button, Card, Col, Form, Input, Row, Select, Spin, Switch, Tag } from "antd";
import api, { errorMessage } from "../api";

// VizyGate's own details for GST invoices (the seller) and how plan prices are taxed. Online payment in
// company dashboards stays off until these are filled in and the Razorpay keys are in the backend .env.

const BillingSettings = () => {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const [info, setInfo] = useState(null);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const gstin = Form.useWatch("gstin", form) || "";

  const fill = (s) => {
    setInfo(s);
    form.setFieldsValue({
      legalName: s.legalName, gstin: s.gstin, pan: s.pan, address: s.address, stateCode: s.stateCode || undefined,
      email: s.email, phone: s.phone, sac: s.sac, gstRate: s.gstRate, pricesIncludeGst: !!s.pricesIncludeGst,
      invoicePrefix: s.invoicePrefix, onlinePayments: s.onlinePayments !== false,
    });
  };

  useEffect(() => {
    api.billingSettings().then(fill).catch((err) => setError(errorMessage(err)));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const states = useMemo(
    () => Object.entries(info?.states || {}).map(([code, name]) => ({ value: code, label: `${name} (${code})` })),
    [info]
  );
  // The state is part of the GSTIN
  const gstinState = gstin.length >= 2 && info?.states?.[gstin.slice(0, 2).toUpperCase()] ? gstin.slice(0, 2) : null;
  useEffect(() => {
    if (gstinState) form.setFieldValue("stateCode", gstinState);
  }, [gstinState, form]);

  const save = async (values) => {
    setSaving(true);
    try {
      fill(await api.saveBillingSettings(values));
      message.success("Billing settings saved");
    } catch (err) {
      message.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (error) return <Alert type="error" showIcon message={error} />;
  if (!info) return <Spin style={{ display: "block", margin: "80px auto" }} />;

  const rp = info.razorpay;
  return (
    <>
      <div className="page-header">
        <div>
          <h1>Billing settings</h1>
          <p className="muted">VizyGate&apos;s details on every GST invoice, and how plan prices are taxed.</p>
        </div>
      </div>

      <Card className="panel" style={{ marginBottom: 16 }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          <b>Online payment:</b>
          {info.enabled ? <Tag color="green">On</Tag> : <Tag color="red">Off</Tag>}
          <span className="muted">Razorpay keys:</span>
          {rp.configured ? <Tag color={rp.testMode ? "orange" : "green"}>{rp.testMode ? "Test mode" : "Live"}</Tag> : <Tag>Not set</Tag>}
          <span className="muted">Webhook secret:</span>
          {rp.webhook ? <Tag color="green">Set</Tag> : <Tag color="orange">Not set</Tag>}
        </div>
        {!rp.configured && (
          <Alert
            style={{ marginTop: 12 }}
            type="info"
            showIcon
            message="Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to the backend .env and restart it."
          />
        )}
        {rp.configured && !rp.webhook && (
          <Alert
            style={{ marginTop: 12 }}
            type="warning"
            showIcon
            message="Without the webhook a payment is confirmed only while the payer's browser stays open. In Razorpay → Webhooks add <backend>/payments/razorpay/webhook (payment.captured, payment.authorized, payment.failed, order.paid) and put its secret in RAZORPAY_WEBHOOK_SECRET."
          />
        )}
        {info.problem && <Alert style={{ marginTop: 12 }} type="warning" showIcon message={info.problem} />}
      </Card>

      <Card className="panel">
        <Form form={form} layout="vertical" onFinish={save} requiredMark={false}>
          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item name="legalName" label="Legal name" rules={[{ required: true, message: "Enter the legal name" }]}>
                <Input maxLength={120} placeholder="As on the GST certificate" />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="gstin" label="GSTIN" normalize={(v) => (v || "").toUpperCase().replace(/\s+/g, "")}>
                <Input maxLength={15} placeholder="24ABCDE1234F1Z5" />
              </Form.Item>
            </Col>
            <Col xs={24}>
              <Form.Item name="address" label="Registered address" rules={[{ required: true, message: "Enter the address" }]}>
                <Input.TextArea rows={2} maxLength={300} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="stateCode" label="State" extra={gstinState ? "Taken from the GSTIN" : undefined}>
                <Select showSearch optionFilterProp="label" options={states} disabled={!!gstinState} placeholder="State" />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="pan" label="PAN" normalize={(v) => (v || "").toUpperCase()}>
                <Input maxLength={10} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="email" label="Billing email (on the invoice)">
                <Input maxLength={120} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="phone" label="Phone (on the invoice)">
                <Input maxLength={20} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="sac" label="SAC code" extra="Confirm with your CA">
                <Input maxLength={8} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="gstRate" label="GST rate">
                <Select options={[0, 5, 12, 18, 28].map((r) => ({ value: r, label: `${r}%` }))} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="invoicePrefix" label="Invoice prefix" extra="e.g. VG/2026-27/0001" normalize={(v) => (v || "").toUpperCase()}>
                <Input maxLength={4} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                name="pricesIncludeGst"
                label="Plan prices include GST"
                valuePropName="checked"
                extra="Off: ₹1,000 plan = ₹1,000 + GST. On: ₹1,000 plan already has GST in it."
              >
                <Switch />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="onlinePayments" label="Online payment in dashboards" valuePropName="checked" extra="Turn off to accept plan requests only.">
                <Switch />
              </Form.Item>
            </Col>
          </Row>
          <Button type="primary" htmlType="submit" loading={saving}>
            Save
          </Button>
        </Form>
      </Card>
    </>
  );
};

export default BillingSettings;
