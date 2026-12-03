import React, { useEffect, useState, useCallback } from 'react';
import {
  Card, Typography, Table, Tag, Space, Button, Modal, Dropdown,
  Descriptions, Timeline, Empty, Input, Select, message, Popconfirm,
  Form, InputNumber, Row, Col, Divider, Alert,
} from 'antd';
import {
  SearchOutlined, ReloadOutlined, EyeOutlined, CloseCircleOutlined,
  CheckCircleOutlined, MoreOutlined, FileExcelOutlined, EditOutlined,
  PlusOutlined, DeleteOutlined, InfoCircleOutlined,
} from '@ant-design/icons';
import * as XLSX from 'xlsx';
import dayjs from 'dayjs';
import { formatDate, formatTime } from '../../utils/date';
import { api } from '../../services/api';
import { CURRENCY } from '../../types/index';
import type { OrderStatus } from '../../types/index';
import { useAuthStore } from '../../store/auth.store';

const { Title, Text } = Typography;

const STATUS_COLOR: Record<string, string> = {
  DRAFT: 'default', SUBMITTED: 'processing', BRANCH_REVIEW: 'blue',
  PENDING: 'warning', APPROVED: 'cyan', READY_FOR_DELIVERY: 'geekblue',
  INVOICED: 'purple', COMPLETED: 'green', CANCELLED: 'error',
};

interface OrderItem {
  id: string; quantity: number; unitPrice: number; totalPrice: number;
  batchNumber?: string | null;
  expiryDate?: string | null;
  isManualBatch?: boolean;
  focQty?: number;
  sampleQty?: number;
  promoQty?: number;
  product: { id: string; name: string; sku: string };
}
interface OrderRecord {
  id: string; orderNumber: string; status: OrderStatus;
  orderDate: string; totalAmount: number; subtotal: number; tax: number;
  discount: number; notes: string | null;
  paymentTerm?: string | null;
  discountCategory?: string | null;
  manualDiscount?: number | null;
  manualDiscountType?: string | null;
  manualDiscountRate?: number | null;
  cashDownDiscount?: number | null;
  cashback?: number | null;
  partnerCommission?: number | null;
  partnerCommissionCategory?: string | null;
  partnerCommissionType?: string | null;
  partnerCommissionRate?: number | null;
  paymentAmount?: number | null;
  paymentMethod?: string | null;
  paymentReference?: string | null;
  paymentNotes?: string | null;
  branch: { name: string; code: string };
  customer: { name: string; code: string };
  phone?: string | null;
  deliveryAddress?: string | null;
  srName?: string | null;
  srPhone?: string | null;
  salesRep: { code: string; user: { firstName: string; lastName: string } };
  items: OrderItem[];
  statusHistory: Array<{ fromStatus: string | null; toStatus: string; reason: string | null; createdAt: string }>;
}

export const Orders: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [detailOrder, setDetailOrder] = useState<OrderRecord | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [exportLoading, setExportLoading] = useState(false);
  const [batchData, setBatchData] = useState<any>(null);
  const [batchLoading, setBatchLoading] = useState(false);
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [selectedItemForBatch, setSelectedItemForBatch] = useState<any>(null);
  const [savingBatch, setSavingBatch] = useState(false);
  const { user } = useAuthStore();

  // Edit Order Products states
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<OrderRecord | null>(null);
  const [editForm] = Form.useForm();
  const [catalogProducts, setCatalogProducts] = useState<any[]>([]);
  const [productsLoading, setProductsLoading] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editCalculatedTotals, setEditCalculatedTotals] = useState({ subtotal: 0, total: 0 });

  const handleExportExcel = async () => {
    try {
      setExportLoading(true);
      message.loading({ content: 'Exporting orders to Excel...', key: 'exportOrders' });
      const res = await api.get('/orders', {
        params: {
          page: 1,
          limit: 10000,
          search: search || undefined,
          status: statusFilter || undefined,
        },
      });

      if (!res.data.success || !Array.isArray(res.data.data) || res.data.data.length === 0) {
        message.warning({ content: 'No orders data to export', key: 'exportOrders' });
        return;
      }

      const rows = res.data.data.map((o: any, index: number) => ({
        'No.': index + 1,
        'Order Number': o.orderNumber || '',
        'Order Date': dayjs(o.orderDate).format('YYYY-MM-DD HH:mm'),
        'Status': (o.status || '').replace(/_/g, ' '),
        'Customer Code': o.customer?.code || '',
        'Customer Name': o.customer?.name || '',
        'Phone Number': o.phone || '',
        'Delivery Address': o.deliveryAddress || '',
        'Branch': o.branch?.name || '',
        'Sales Representative': o.salesRep?.user ? `${o.salesRep.user.firstName} ${o.salesRep.user.lastName}` : (o.salesRep?.code || '—'),
        'SR Name': o.srName || '',
        'SR Phone Number': o.srPhone || '',
        'Items Count': o.items?.length || 0,
        'Subtotal (MMK)': Math.round(Number(o.subtotal || 0)),
        'Discount (MMK)': Math.round(Number(o.discount || 0)),
        'Tax (MMK)': Math.round(Number(o.tax || 0)),
        'Total Amount (MMK)': Math.round(Number(o.totalAmount || 0)),
        'Payment Method': o.paymentMethod || '—',
        'Payment Amount (MMK)': o.paymentAmount ? Math.round(Number(o.paymentAmount)) : 0,
        'Payment Reference': o.paymentReference || '',
        'Notes': o.notes || '',
      }));

      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Orders');
      XLSX.writeFile(wb, `Orders_Export_${dayjs().format('YYYYMMDD_HHmmss')}.xlsx`);
      message.success({ content: `Successfully exported ${rows.length} orders!`, key: 'exportOrders' });
    } catch (err: any) {
      console.error(err);
      message.error({ content: err?.response?.data?.message || 'Failed to export orders', key: 'exportOrders' });
    } finally {
      setExportLoading(false);
    }
  };

  const fetchOrders = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get('/orders', {
        params: {
          page, limit: pageSize,
          search: search || undefined,
          status: statusFilter || undefined,
        },
      });
      if (res.data.success) {
        setOrders(res.data.data);
        setTotal(res.data.meta?.total || 0);
      }
    } catch { } finally { setLoading(false); }
  }, [page, pageSize, search, statusFilter]);

  useEffect(() => {
    fetchOrders();
    const handleUpdate = () => {
      fetchOrders();
    };
    window.addEventListener('api-update:order', handleUpdate);
    return () => {
      window.removeEventListener('api-update:order', handleUpdate);
    };
  }, [fetchOrders]);

  const fetchAvailableBatches = async (id: string) => {
    try {
      setBatchLoading(true);
      const res = await api.get(`/orders/${id}/available-batches`);
      if (res.data.success) {
        setBatchData(res.data.data);
      }
    } catch {
      // Silently handle if not yet accessible
    } finally {
      setBatchLoading(false);
    }
  };

  const handleSelectBatch = async (orderItemId: string, batchNumber: string) => {
    if (!detailOrder) return;
    try {
      setSavingBatch(true);
      const res = await api.patch(`/orders/${detailOrder.id}/items/batch`, {
        allocations: [{ orderItemId, batchNumber }],
      });
      if (res.data.success) {
        message.success(`Batch ${batchNumber} assigned successfully`);
        const orderRes = await api.get(`/orders/${detailOrder.id}`);
        if (orderRes.data.success) {
          setDetailOrder(orderRes.data.data);
        }
        await fetchAvailableBatches(detailOrder.id);
        setBatchModalOpen(false);
        setSelectedItemForBatch(null);
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Failed to update batch');
    } finally {
      setSavingBatch(false);
    }
  };

  const handleViewDetail = async (id: string) => {
    try {
      const res = await api.get(`/orders/${id}`);
      if (res.data.success) {
        setDetailOrder(res.data.data);
        setDetailOpen(true);
        fetchAvailableBatches(id);
      }
    } catch { message.error('Failed to load order details'); }
  };

  const handleStatusTransition = async (id: string, newStatus: OrderStatus, reason?: string) => {
    try {
      setActionLoading(true);
      const res = await api.post(`/orders/${id}/transition`, { status: newStatus, reason });
      if (res.data.success) {
        const actualStatus = res.data.data?.status || newStatus;
        const statusText = actualStatus.replace(/_/g, ' ');
        if (actualStatus !== newStatus) {
          message.warning(`Order moved to ${statusText}. Check the status history for the hold reason.`);
        } else {
          message.success(`Order ${statusText}`);
        }
        fetchOrders();
        if (detailOpen) { setDetailOpen(false); }
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Failed to update order');
    } finally { setActionLoading(false); }
  };

  const loadCatalogProducts = useCallback(async () => {
    if (catalogProducts.length > 0) return;
    try {
      setProductsLoading(true);
      const res = await api.get('/products', { params: { limit: 1000, isActive: 'true' } });
      if (res.data.success && Array.isArray(res.data.data)) {
        setCatalogProducts(res.data.data);
      }
    } catch {
      // ignore
    } finally {
      setProductsLoading(false);
    }
  }, [catalogProducts.length]);

  const openEditOrderModal = async (record: OrderRecord) => {
    setEditingOrder(record);
    loadCatalogProducts();

    const formItems = (record.items || []).map((it: any) => {
      const isFoc = (it.focQty || 0) > 0 && (it.quantity || 0) === 0;
      const isSample = (it.sampleQty || 0) > 0 && (it.quantity || 0) === 0;
      const pId = it.productId || it.product?.id;
      return {
        productId: pId,
        productName: it.product?.name || '',
        sku: it.product?.sku || '',
        itemType: isFoc ? 'FOC' : (isSample ? 'Sample' : 'Regular'),
        quantity: isFoc ? (it.focQty || 1) : (isSample ? (it.sampleQty || 1) : (it.quantity || 1)),
        unitPrice: isFoc || isSample ? 0 : Number(it.unitPrice || 0),
        discount: Number(it.discount || 0),
      };
    });

    editForm.setFieldsValue({
      reason: '',
      notes: record.notes || '',
      deliveryAddress: record.deliveryAddress || '',
      phone: record.phone || '',
      items: formItems.length > 0 ? formItems : [{ itemType: 'Regular', quantity: 1, unitPrice: 0 }],
    });

    let sub = 0;
    formItems.forEach((it: any) => {
      if (it.itemType === 'Regular') {
        sub += (Number(it.quantity) || 0) * (Number(it.unitPrice) || 0);
      }
    });
    setEditCalculatedTotals({ subtotal: sub, total: sub });
    setEditModalOpen(true);
  };

  const handleEditFormChange = () => {
    const values = editForm.getFieldsValue();
    const items = values?.items || [];
    let sub = 0;
    items.forEach((it: any) => {
      if (it && it.itemType === 'Regular') {
        sub += (Number(it.quantity) || 0) * (Number(it.unitPrice) || 0);
      }
    });
    setEditCalculatedTotals({ subtotal: sub, total: sub });
  };

  const handleSaveEditOrder = async () => {
    try {
      const values = await editForm.validateFields();
      if (!editingOrder) return;
      if (!values.items || values.items.length === 0) {
        message.error('Order must contain at least one product item');
        return;
      }

      setSavingEdit(true);
      const payload = {
        reason: values.reason,
        notes: values.notes,
        deliveryAddress: values.deliveryAddress,
        phone: values.phone,
        items: values.items.map((it: any) => ({
          productId: it.productId,
          quantity: it.itemType === 'Regular' ? Number(it.quantity) : 0,
          focQty: it.itemType === 'FOC' ? Number(it.quantity) : 0,
          sampleQty: it.itemType === 'Sample' ? Number(it.quantity) : 0,
          unitPrice: it.itemType === 'Regular' ? Number(it.unitPrice) : 0,
          discount: Number(it.discount) || 0,
        })),
      };

      const res = await api.put(`/orders/${editingOrder.id}`, payload);
      if (res.data.success) {
        message.success('Order products and status history updated successfully');
        setEditModalOpen(false);
        setEditingOrder(null);
        fetchOrders();
        if (detailOpen && detailOrder?.id === editingOrder.id) {
          handleViewDetail(editingOrder.id);
        }
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || err.message || 'Failed to update order');
    } finally {
      setSavingEdit(false);
    }
  };

  const columns = [
    {
      title: 'Order #',
      dataIndex: 'orderNumber',
      key: 'orderNumber',
      width: 130,
      render: (num: string) => <Text code style={{ fontWeight: 700, color: 'var(--primary-color)' }}>{num}</Text>,
    },
    {
      title: 'Customer',
      key: 'customer',
      width: 150,
      render: (_: any, r: OrderRecord) => (
        <Space orientation="vertical" size={0}>
          <Text strong style={{ fontSize: '13px' }}>{r.customer?.name || '—'}</Text>
          <Text type="secondary" style={{ fontSize: '11px' }}>{r.customer?.code}</Text>
        </Space>
      ),
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      width: 140,
      render: (s: string) => (
        <Tag color={STATUS_COLOR[s] || 'default'} style={{ border: 'none', borderRadius: '10px', fontWeight: 600 }}>
          {s.replace(/_/g, ' ')}
        </Tag>
      ),
    },
    {
      title: 'Branch',
      key: 'branch',
      width: 120,
      render: (_: any, r: OrderRecord) => <Text>{r.branch?.name || '—'}</Text>,
    },
    {
      title: 'Sales Rep',
      key: 'rep',
      width: 150,
      render: (_: any, r: OrderRecord) => {
        const s = r.salesRep;
        return (
          <div>
            {s ? <Text strong style={{ fontSize: '13px' }}>{s.user?.firstName} {s.user?.lastName}</Text> : <Text type="secondary">—</Text>}
            {(r.srName || r.srPhone) && (
              <div style={{ fontSize: '11px', color: '#4F46E5', fontWeight: 500, marginTop: '2px' }}>
                {r.srName && <div>SR: {r.srName}</div>}
                {r.srPhone && <div style={{ color: '#64748B' }}>Tel: {r.srPhone}</div>}
              </div>
            )}
          </div>
        );
      },
    },
    {
      title: 'Date',
      dataIndex: 'orderDate',
      key: 'orderDate',
      width: 105,
      render: (d: string) => formatDate(d),
    },
    {
      title: 'Time',
      dataIndex: 'orderDate',
      key: 'orderTime',
      width: 95,
      render: (d: string) => formatTime(d),
    },
    {
      title: 'Total',
      dataIndex: 'totalAmount',
      key: 'totalAmount',
      width: 130,
      render: (amt: number) => <Text strong style={{ color: 'var(--primary-color)' }}>{Math.round(Number(amt)).toLocaleString()} {CURRENCY.symbol}</Text>,
    },
    {
      title: 'Actions',
      key: 'actions',
      width: 100,
      render: (_: any, r: OrderRecord) => {
        const items: Array<{ key: string; label: React.ReactNode; icon?: React.ReactNode; danger?: boolean }> = [];
        items.push({ key: 'view', icon: <EyeOutlined />, label: 'View Details' });

        if (['SUBMITTED', 'DRAFT', 'PENDING', 'BRANCH_REVIEW'].includes(r.status) &&
            ['SUPER_ADMIN', 'HQ_MANAGER', 'PURCHASE_ORDER', 'SR_ADMIN', 'BRANCH_MANAGER'].includes(user?.role?.name || '')) {
          items.push({ key: 'edit_products', icon: <EditOutlined />, label: 'Edit Products' });
        }
        
        if (['SUBMITTED', 'PENDING'].includes(r.status)) {
          if (['SUPER_ADMIN', 'HQ_MANAGER', 'PURCHASE_ORDER', 'SR_ADMIN'].includes(user?.role?.name || '')) {
            items.push({ key: 'po_accept', icon: <CheckCircleOutlined />, label: 'Action By PO / SR Admin' });
          }
          if (user?.role?.name === 'BRANCH_MANAGER') {
            items.push({ key: 'bm_accept', icon: <CheckCircleOutlined />, label: 'Action By Branch Manager' });
          }
        }
        
        if (r.status === 'FINANCE_REVIEW') {
          if (user?.role?.name === 'SUPER_ADMIN' || user?.role?.name === 'FINANCE_OFFICER' || user?.role?.name === 'HQ_MANAGER' || user?.role?.name === 'BRANCH_MANAGER') {
            items.push({ key: 'finance_approve', icon: <CheckCircleOutlined />, label: 'Action By Finance' });
          }
        }
        
        if (['SUBMITTED', 'DRAFT', 'PENDING'].includes(r.status)) {
          items.push({ key: 'cancel', icon: <CloseCircleOutlined />, label: 'Cancel Order', danger: true });
        }

        const onMenuClick = ({ key }: { key: string }) => {
          switch (key) {
            case 'view':
              handleViewDetail(r.id);
              break;
            case 'edit_products':
              openEditOrderModal(r);
              break;
            case 'po_accept':
            case 'bm_accept':
              Modal.confirm({
                title: 'Accept order and send to Finance?',
                content: 'This will move the order to finance review.',
                okText: 'Accept',
                cancelText: 'Cancel',
                onOk: () => handleStatusTransition(r.id, 'FINANCE_REVIEW', 'Accepted, pending Finance'),
              });
              break;
            case 'finance_approve':
              Modal.confirm({
                title: 'Approve order and generate Invoice?',
                content: 'This will finalize the order and generate an invoice.',
                okText: 'Approve',
                cancelText: 'Cancel',
                onOk: () => handleStatusTransition(r.id, 'APPROVED', 'Approved by Finance'),
              });
              break;
            case 'cancel':
              Modal.confirm({
                title: 'Cancel this order?',
                content: 'Are you sure you want to cancel this order?',
                okText: 'Yes, Cancel',
                okType: 'danger',
                cancelText: 'No',
                onOk: () => handleStatusTransition(r.id, 'CANCELLED', 'Cancelled by admin'),
              });
              break;
          }
        };

        return (
          <Dropdown menu={{ items, onClick: onMenuClick }} trigger={['click']}>
            <Button icon={<MoreOutlined />} style={{ borderRadius: '10px', fontSize: '13px' }}>
              Actions
            </Button>
          </Dropdown>
        );
      },
    },
  ];

  return (
    <div className="animate-fade-in" style={{ paddingBottom: '24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <Title level={2} style={{ margin: 0, fontWeight: 700 }}>All Orders</Title>
          <Text type="secondary">View and manage all orders across branches</Text>
        </div>
        <Space wrap>
          <Button
            icon={<FileExcelOutlined />}
            onClick={handleExportExcel}
            loading={exportLoading}
            style={{ borderRadius: '12px', color: '#16A34A', borderColor: '#86EFAC', fontWeight: 600 }}
          >
            Export Excel
          </Button>
          <Button icon={<ReloadOutlined />} onClick={fetchOrders} style={{ borderRadius: '12px' }}>Refresh</Button>
        </Space>
      </div>

      <Card className="glass-card" variant="borderless" style={{ marginBottom: '20px' }}>
        <Space wrap>
          <Input
            placeholder="Search by order number or customer..."
            prefix={<SearchOutlined />}
            value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            style={{ width: 280, borderRadius: '12px' }} allowClear
          />
          <Select
            value={statusFilter || 'all'} style={{ width: 180 }}
            onChange={(v) => { setStatusFilter(v === 'all' ? '' : v); setPage(1); }}
          >
            <Select.Option value="all">All Statuses</Select.Option>
            {Object.keys(STATUS_COLOR).map((s) => (
              <Select.Option key={s} value={s}>{s.replace(/_/g, ' ')}</Select.Option>
            ))}
          </Select>
        </Space>
      </Card>

      <Card className="glass-card" variant="borderless" styles={{ body: { padding: '0px' } }}>
        {orders.length === 0 && !loading ? (
          <Empty
            image={<CheckCircleOutlined style={{ fontSize: '64px', color: '#d1d5db' }} />}
            description="No orders found."
            style={{ padding: '60px 0' }}
          />
        ) : (
          <Table
            columns={columns}
            dataSource={orders.map((o) => ({ ...o, key: o.id }))}
            loading={loading}
            pagination={{
              current: page, pageSize, total, showSizeChanger: true,
              onChange: (p, s) => { setPage(p); setPageSize(s); },
              style: { padding: '16px' },
            }}
            scroll={{ x: 1100 }}
          />
        )}
      </Card>

      {/* Detail Modal */}
      <Modal
        title={
          <Space>
            <Text strong style={{ fontSize: '18px' }}>Order {detailOrder?.orderNumber}</Text>
            {detailOrder && (
              <Tag color={STATUS_COLOR[detailOrder.status]} style={{ border: 'none', borderRadius: '10px', fontWeight: 600 }}>
                {detailOrder.status.replace(/_/g, ' ')}
              </Tag>
            )}
          </Space>
        }
        open={detailOpen}
        onCancel={() => setDetailOpen(false)}
        footer={
          detailOrder ? (
            <Space>
              {['SUBMITTED', 'DRAFT', 'PENDING', 'BRANCH_REVIEW'].includes(detailOrder.status) &&
               ['SUPER_ADMIN', 'HQ_MANAGER', 'PURCHASE_ORDER', 'SR_ADMIN', 'BRANCH_MANAGER'].includes(user?.role?.name || '') && (
                <Button
                  icon={<EditOutlined />}
                  onClick={() => {
                    setDetailOpen(false);
                    openEditOrderModal(detailOrder);
                  }}
                  style={{ borderColor: '#4F46E5', color: '#4F46E5', fontWeight: 600 }}
                >
                  Edit Products
                </Button>
              )}
              {['SUBMITTED', 'PENDING'].includes(detailOrder.status) &&
               ['SUPER_ADMIN', 'HQ_MANAGER', 'PURCHASE_ORDER', 'SR_ADMIN'].includes(user?.role?.name || '') && (
                <Button
                  type="primary"
                  icon={<CheckCircleOutlined />}
                  loading={actionLoading}
                  onClick={() => handleStatusTransition(detailOrder.id, 'FINANCE_REVIEW', 'Accepted, pending Finance')}
                >
                  Accept Order (PO / SR Admin)
                </Button>
              )}
              {['SUBMITTED', 'PENDING'].includes(detailOrder.status) &&
               user?.role?.name === 'BRANCH_MANAGER' && (
                <Button
                  type="primary"
                  icon={<CheckCircleOutlined />}
                  loading={actionLoading}
                  onClick={() => handleStatusTransition(detailOrder.id, 'FINANCE_REVIEW', 'Accepted, pending Finance')}
                >
                  Accept Order (BM)
                </Button>
              )}
              {detailOrder.status === 'FINANCE_REVIEW' &&
               ['SUPER_ADMIN', 'HQ_MANAGER', 'FINANCE_OFFICER', 'BRANCH_MANAGER'].includes(user?.role?.name || '') && (
                <Button
                  type="primary"
                  icon={<CheckCircleOutlined />}
                  loading={actionLoading}
                  onClick={() => handleStatusTransition(detailOrder.id, 'APPROVED', 'Approved by Finance')}
                >
                  Approve Order (Finance)
                </Button>
              )}
              {['SUBMITTED', 'DRAFT', 'PENDING'].includes(detailOrder.status) && (
                <Popconfirm
                  title="Cancel this order?"
                  onConfirm={() => handleStatusTransition(detailOrder.id, 'CANCELLED', 'Cancelled by admin')}
                  okText="Yes, Cancel" okButtonProps={{ danger: true }}
                >
                  <Button danger icon={<CloseCircleOutlined />} loading={actionLoading}>Cancel Order</Button>
                </Popconfirm>
              )}
              <Button onClick={() => setDetailOpen(false)}>Close</Button>
            </Space>
          ) : null
        }
        width={920} destroyOnHidden
      >
        {detailOrder && (
          <>
            <Descriptions bordered size="small" column={2} style={{ marginBottom: '20px' }}>
              <Descriptions.Item label="Customer">{detailOrder.customer?.name}</Descriptions.Item>
              <Descriptions.Item label="Branch">{detailOrder.branch?.name}</Descriptions.Item>
              <Descriptions.Item label="Sales Rep">
                {detailOrder.salesRep ? `${detailOrder.salesRep.user?.firstName} ${detailOrder.salesRep.user?.lastName}` : '—'}
              </Descriptions.Item>
              {(detailOrder.srName || detailOrder.srPhone) && (
                <>
                  <Descriptions.Item label="SR Name">
                    <Text strong style={{ color: '#4F46E5' }}>{detailOrder.srName || '—'}</Text>
                  </Descriptions.Item>
                  <Descriptions.Item label="SR Phone Number">
                    <Text strong>{detailOrder.srPhone || '—'}</Text>
                  </Descriptions.Item>
                </>
              )}
              <Descriptions.Item label="Date">{formatDate(detailOrder.orderDate)}</Descriptions.Item>
              <Descriptions.Item label="Time">{formatTime(detailOrder.orderDate)}</Descriptions.Item>
              <Descriptions.Item label="Subtotal">{Math.round(Number(detailOrder.subtotal)).toLocaleString()} {CURRENCY.symbol}</Descriptions.Item>
              <Descriptions.Item label="Payment Term">
                <Tag color={
                  detailOrder.paymentTerm === 'CASH_DOWN' ? 'green' :
                  detailOrder.paymentTerm === 'CD' ? 'cyan' :
                  detailOrder.paymentTerm === 'CONSIGNMENT' ? 'purple' :
                  detailOrder.paymentTerm === 'PTRN' ? 'orange' : 'blue'
                }>
                  {detailOrder.paymentTerm || (Number(detailOrder.cashDownDiscount || 0) > 0 ? 'Cash Down (2%)' : 'Credit')}
                </Tag>
              </Descriptions.Item>
              {Number(detailOrder.discount) - Number(detailOrder.manualDiscount || 0) > 0 && (
                <Descriptions.Item label="Promo Discount">
                  -{Math.round(Number(detailOrder.discount) - Number(detailOrder.manualDiscount || 0)).toLocaleString()} {CURRENCY.symbol}
                </Descriptions.Item>
              )}
              {Number(detailOrder.manualDiscount || 0) > 0 && (
                <Descriptions.Item label={
                  detailOrder.discountCategory === 'TRADE_DISCOUNT' ? 'Trade Discount' :
                  detailOrder.discountCategory === 'TMA_DISCOUNT' ? 'TMA Discount' : 'Discount'
                }>
                  -{Math.round(Number(detailOrder.manualDiscount)).toLocaleString()} {CURRENCY.symbol}
                  {detailOrder.manualDiscountType === 'PERCENTAGE' && detailOrder.manualDiscountRate ? ` (${detailOrder.manualDiscountRate}%)` : ''}
                </Descriptions.Item>
              )}
              {Number(detailOrder.cashDownDiscount || 0) > 0 && (
                <Descriptions.Item label="Cash Down Discount">
                  -{Math.round(Number(detailOrder.cashDownDiscount)).toLocaleString()} {CURRENCY.symbol}
                </Descriptions.Item>
              )}
              <Descriptions.Item label="Tax">{Math.round(Number(detailOrder.tax)).toLocaleString()} {CURRENCY.symbol}</Descriptions.Item>
              {Number(detailOrder.cashback || 0) > 0 && (
                <Descriptions.Item label="Cashback">
                  -{Math.round(Number(detailOrder.cashback)).toLocaleString()} {CURRENCY.symbol}
                </Descriptions.Item>
              )}
              {Number(detailOrder.partnerCommission || 0) > 0 && (
                <Descriptions.Item label={detailOrder.partnerCommissionCategory === 'DELIVERY' ? 'Delivery' : 'Partner Coms'}>
                  -{Math.round(Number(detailOrder.partnerCommission)).toLocaleString()} {CURRENCY.symbol}
                  {detailOrder.partnerCommissionType === 'PERCENTAGE' && detailOrder.partnerCommissionRate ? ` (${detailOrder.partnerCommissionRate}%)` : ''}
                </Descriptions.Item>
              )}
              <Descriptions.Item label="Total">
                <strong style={{ color: 'var(--primary-color)', fontSize: '16px' }}>
                  {Math.round(Number(detailOrder.totalAmount)).toLocaleString()} {CURRENCY.symbol}
                </strong>
              </Descriptions.Item>
              <Descriptions.Item label="Status">
                <Tag color={STATUS_COLOR[detailOrder.status]}>{detailOrder.status.replace(/_/g, ' ')}</Tag>
              </Descriptions.Item>

              {detailOrder.notes && <Descriptions.Item label="Notes" span={2}>{detailOrder.notes}</Descriptions.Item>}
            </Descriptions>

            <Title level={5} style={{ marginBottom: '10px' }}>Order Items</Title>
            {(() => {
              const splitItems: any[] = [];
              if (detailOrder?.items) {
                detailOrder.items.forEach((item: any) => {
                  const itemBatchInfo = batchData?.items?.find((b: any) => b.orderItemId === item.id);
                  const effectiveBatch = item.batchNumber || itemBatchInfo?.currentBatchNumber || null;
                  const effectiveExpiry = item.expiryDate || itemBatchInfo?.currentExpiryDate || null;
                  const isManual = item.isManualBatch ?? itemBatchInfo?.isManualBatch ?? false;

                  const chargeQty = item.quantity - (item.promoQty || 0);
                  if (chargeQty > 0) {
                    splitItems.push({
                      key: `${item.id}-charge`,
                      orderItemId: item.id,
                      name: item.product.name,
                      sku: item.product.sku,
                      qty: chargeQty,
                      type: 'Charge',
                      unitPrice: item.unitPrice,
                      totalPrice: item.totalPrice,
                      batchNumber: effectiveBatch,
                      expiryDate: effectiveExpiry,
                      isManual,
                      rawItem: item,
                      itemBatchInfo,
                    });
                  }
                  if (item.promoQty && item.promoQty > 0) {
                    splitItems.push({
                      key: `${item.id}-promo`,
                      orderItemId: item.id,
                      name: item.product.name,
                      sku: item.product.sku,
                      qty: item.promoQty,
                      type: 'Promo',
                      unitPrice: 0,
                      totalPrice: 0,
                      batchNumber: effectiveBatch,
                      expiryDate: effectiveExpiry,
                      isManual,
                      rawItem: item,
                      itemBatchInfo,
                    });
                  }
                  if (item.focQty && item.focQty > 0) {
                    splitItems.push({
                      key: `${item.id}-foc`,
                      orderItemId: item.id,
                      name: item.product.name,
                      sku: item.product.sku,
                      qty: item.focQty,
                      type: 'FOC',
                      unitPrice: 0,
                      totalPrice: 0,
                      batchNumber: effectiveBatch,
                      expiryDate: effectiveExpiry,
                      isManual,
                      rawItem: item,
                      itemBatchInfo,
                    });
                  }
                  if (item.sampleQty && item.sampleQty > 0) {
                    splitItems.push({
                      key: `${item.id}-sample`,
                      orderItemId: item.id,
                      name: item.product.name,
                      sku: item.product.sku,
                      qty: item.sampleQty,
                      type: 'Sample',
                      unitPrice: 0,
                      totalPrice: 0,
                      batchNumber: effectiveBatch,
                      expiryDate: effectiveExpiry,
                      isManual,
                      rawItem: item,
                      itemBatchInfo,
                    });
                  }
                });
              }

              const canEditBatch = ['SUBMITTED', 'PENDING', 'BRANCH_REVIEW', 'FINANCE_REVIEW'].includes(detailOrder.status) &&
                ['SUPER_ADMIN', 'HQ_MANAGER', 'PURCHASE_ORDER', 'SR_ADMIN', 'BRANCH_MANAGER'].includes(user?.role?.name || '');

              const itemColumns: any[] = [
                {
                  title: 'Product',
                  key: 'product',
                  render: (_a: any, r: any) => (
                    <div>
                      <Text strong>{r.name}</Text>
                      <br />
                      <Text type="secondary" style={{ fontSize: '11px' }}>SKU: {r.sku}</Text>
                    </div>
                  ),
                },
                {
                  title: 'Type',
                  dataIndex: 'type',
                  key: 'type',
                  width: 85,
                  render: (t: string) => (
                    <Tag
                      color={t === 'Charge' ? 'blue' : t === 'Promo' ? 'green' : t === 'FOC' ? 'pink' : 'purple'}
                      style={{ border: 'none', borderRadius: '6px', fontWeight: 600 }}
                    >
                      {t === 'Promo' ? 'Promo Free' : t}
                    </Tag>
                  ),
                },
                { title: 'Qty', dataIndex: 'qty', key: 'qty', width: 65, render: (v: number) => <Text strong>{v}</Text> },
                {
                  title: 'Assigned Batch & Expiry',
                  key: 'batch',
                  width: 220,
                  render: (_: any, r: any) => {
                    return (
                      <div>
                        {r.batchNumber ? (
                          <>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <Text strong style={{ color: '#1e293b', fontSize: '13px' }}>{r.batchNumber}</Text>
                              {r.isManual ? (
                                <Tag color="gold" style={{ fontSize: '10px', borderRadius: '4px', padding: '0 5px', lineHeight: '18px', fontWeight: 600, border: 'none' }}>
                                  MANUAL
                                </Tag>
                              ) : (
                                <Tag color="blue" style={{ fontSize: '10px', borderRadius: '4px', padding: '0 5px', lineHeight: '18px', fontWeight: 600, border: 'none' }}>
                                  FIFO DEFAULT
                                </Tag>
                              )}
                            </div>
                            {r.expiryDate ? (
                              <Text type="secondary" style={{ fontSize: '11px', display: 'block', marginTop: '2px' }}>
                                Exp: <span style={{ fontWeight: 500, color: '#334155' }}>{dayjs(r.expiryDate).format('DD/MM/YYYY')}</span>
                              </Text>
                            ) : null}
                          </>
                        ) : (
                          <Tag color="default" style={{ borderRadius: '4px', fontSize: '11px' }}>
                            Auto FIFO at Approval
                          </Tag>
                        )}
                      </div>
                    );
                  },
                },
                {
                  title: 'Unit Price',
                  dataIndex: 'unitPrice',
                  key: 'unitPrice',
                  width: 95,
                  render: (v: number) => `${Math.round(Number(v)).toLocaleString()} ${CURRENCY.symbol}`,
                },
                {
                  title: 'Total',
                  dataIndex: 'totalPrice',
                  key: 'totalPrice',
                  width: 105,
                  render: (v: number) => <Text strong>{Math.round(Number(v)).toLocaleString()} {CURRENCY.symbol}</Text>,
                },
              ];

              if (canEditBatch) {
                itemColumns.push({
                  title: 'Batch Action',
                  key: 'batchAction',
                  width: 105,
                  render: (_: any, r: any) => (
                    <Button
                      size="small"
                      type="primary"
                      icon={<EditOutlined style={{ color: '#ffffff' }} />}
                      onClick={() => {
                        const batchInfo = batchData?.items?.find((b: any) => b.orderItemId === r.orderItemId);
                        setSelectedItemForBatch({
                          orderItemId: r.orderItemId,
                          productName: r.name,
                          sku: r.sku,
                          qty: r.qty,
                          batchInfo: batchInfo || null,
                        });
                        setBatchModalOpen(true);
                      }}
                      style={{
                        borderRadius: '6px',
                        fontSize: '12px',
                        fontWeight: 600,
                        color: '#ffffff',
                      }}
                    >
                      <span style={{ color: '#ffffff', fontWeight: 600 }}>Edit Batch</span>
                    </Button>
                  ),
                });
              }

              return (
                <Table
                  size="small"
                  dataSource={splitItems}
                  columns={itemColumns}
                  loading={batchLoading}
                  pagination={false}
                  style={{ marginBottom: '20px' }}
                />
              );
            })()}

            {detailOrder.paymentAmount && (
              <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '8px', padding: '12px 16px', marginBottom: '20px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text strong style={{ fontSize: '14px', color: '#065f46' }}>Recorded Payment</Text>
                  <Text strong style={{ fontSize: '16px', color: '#059669' }}>
                    {Number(detailOrder.paymentAmount).toLocaleString()} {CURRENCY.symbol}
                  </Text>
                </div>
                {detailOrder.paymentMethod && (
                  <div style={{ marginTop: '4px' }}>
                    <Text type="secondary">Method: {detailOrder.paymentMethod.replace(/_/g, ' ')}</Text>
                    {detailOrder.paymentReference && <Text type="secondary"> · Ref: {detailOrder.paymentReference}</Text>}
                  </div>
                )}
                {detailOrder.paymentNotes && (
                  <div style={{ fontSize: '13px', color: '#065f46', marginTop: '8px', padding: '6px 8px', background: '#d1fae5', borderRadius: '4px' }}>
                    <Text strong style={{ marginRight: '4px' }}>Notes:</Text> {detailOrder.paymentNotes}
                  </div>
                )}
              </div>
            )}

            {detailOrder.statusHistory?.length > 0 && (
              <>
                <Title level={5} style={{ marginBottom: '10px' }}>Status History</Title>
                <Timeline
                  items={detailOrder.statusHistory.map((h) => ({
                    color: h.toStatus === 'CANCELLED' ? 'red' : h.toStatus === 'COMPLETED' ? 'green' : 'blue',
                    children: (
                      <div>
                        <Text strong>{h.toStatus.replace(/_/g, ' ')}</Text>
                        <br />
                        <Text type="secondary" style={{ fontSize: '12px' }}>{h.reason || '—'}</Text>
                        <br />
                        <Text type="secondary" style={{ fontSize: '11px' }}>{new Date(h.createdAt).toLocaleString()}</Text>
                      </div>
                    ),
                  }))}
                />
              </>
            )}
          </>
        )}
      </Modal>

      {/* Batch Selection Override Modal */}
      <Modal
        title={
          <div>
            <Title level={5} style={{ margin: 0 }}>
              Select Batch for {selectedItemForBatch?.productName}
            </Title>
            <Text type="secondary" style={{ fontSize: '12px' }}>
              Branch: {detailOrder?.branch?.name} · SKU: {selectedItemForBatch?.sku} · Order Qty: {selectedItemForBatch?.qty}
            </Text>
          </div>
        }
        open={batchModalOpen}
        onCancel={() => {
          setBatchModalOpen(false);
          setSelectedItemForBatch(null);
        }}
        footer={[
          <Button key="close" onClick={() => { setBatchModalOpen(false); setSelectedItemForBatch(null); }}>
            Close
          </Button>,
        ]}
        width={720}
        destroyOnHidden
      >
        <div style={{ marginBottom: '16px', background: '#f8fafc', padding: '12px 16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
          <Text style={{ fontSize: '13px' }}>
            <strong>Default Policy:</strong> The system automatically selects batches using <strong>FIFO (First In, First Out)</strong> based on arrival date in the branch warehouse. You can manually choose any batch below to override the default.
          </Text>
        </div>

        {selectedItemForBatch?.batchInfo?.batches?.length > 0 ? (
          <Table
            size="small"
            rowKey="id"
            dataSource={selectedItemForBatch.batchInfo.batches}
            pagination={false}
            columns={[
              {
                title: 'Batch Number',
                dataIndex: 'batchNumber',
                key: 'batchNumber',
                render: (val: string, record: any) => (
                  <div>
                    <Text strong style={{ fontSize: '13px' }}>{val}</Text>
                    <div style={{ marginTop: '2px', display: 'flex', gap: '4px' }}>
                      {record.isFifoDefault && (
                        <Tag color="blue" style={{ fontSize: '10px', borderRadius: '4px', border: 'none', fontWeight: 600 }}>
                          FIFO DEFAULT
                        </Tag>
                      )}
                      {record.isCurrent && (
                        <Tag color="green" style={{ fontSize: '10px', borderRadius: '4px', border: 'none', fontWeight: 600 }}>
                          CURRENT
                        </Tag>
                      )}
                    </div>
                  </div>
                ),
              },
              {
                title: 'Expiry Date',
                dataIndex: 'expiryDate',
                key: 'expiryDate',
                render: (val: string) => {
                  const exp = dayjs(val);
                  const daysLeft = exp.diff(dayjs(), 'day');
                  const isNear = daysLeft <= 90;
                  return (
                    <div>
                      <Text style={{ fontWeight: 500 }}>{exp.format('DD/MM/YYYY')}</Text>
                      <br />
                      <Tag color={isNear ? 'orange' : 'cyan'} style={{ fontSize: '10px', borderRadius: '4px', border: 'none', fontWeight: 500 }}>
                        {daysLeft > 0 ? `${daysLeft} days left` : 'Expired'}
                      </Tag>
                    </div>
                  );
                },
              },
              {
                title: 'Received (FIFO Order)',
                dataIndex: 'createdAt',
                key: 'createdAt',
                render: (val: string) => dayjs(val).format('DD/MM/YYYY'),
              },
              {
                title: 'Available Qty',
                dataIndex: 'availableQty',
                key: 'availableQty',
                render: (qty: number) => {
                  const hasEnough = qty >= (selectedItemForBatch?.qty || 0);
                  return (
                    <strong style={{ color: hasEnough ? '#10B981' : '#EF4444' }}>
                      {qty}
                    </strong>
                  );
                },
              },
              {
                title: 'Action',
                key: 'action',
                render: (_: any, record: any) => {
                  const hasEnough = record.availableQty >= (selectedItemForBatch?.qty || 0);
                  const isCurrent = record.isCurrent;
                  return (
                    <Button
                      type={isCurrent ? 'default' : 'primary'}
                      size="small"
                      disabled={!hasEnough || isCurrent || savingBatch}
                      loading={savingBatch}
                      onClick={() => handleSelectBatch(selectedItemForBatch.orderItemId, record.batchNumber)}
                      style={{ borderRadius: '6px', fontWeight: 600 }}
                    >
                      {isCurrent ? 'Selected' : 'Select Batch'}
                    </Button>
                  );
                },
              },
            ]}
          />
        ) : (
          <Empty description="No active batches found in branch warehouse" />
        )}
      </Modal>

      {/* Edit Order Products Modal for SR Admin / Super Admin */}
      <Modal
        title={
          <div>
            <Title level={4} style={{ margin: 0, fontWeight: 700, color: '#1e1b4b' }}>
              Edit Order Products — {editingOrder?.orderNumber}
            </Title>
            <Text type="secondary" style={{ fontSize: '13px' }}>
              Customer: <span style={{ fontWeight: 600, color: '#334155' }}>{editingOrder?.customer?.name}</span>
              {' · '}Branch: <span style={{ fontWeight: 600, color: '#334155' }}>{editingOrder?.branch?.name}</span>
              {' · '}Status: <Tag color={STATUS_COLOR[editingOrder?.status || '']}>{editingOrder?.status}</Tag>
            </Text>
          </div>
        }
        open={editModalOpen}
        onCancel={() => {
          if (!savingEdit) {
            setEditModalOpen(false);
            setEditingOrder(null);
          }
        }}
        width={880}
        destroyOnHidden
        footer={[
          <Button key="cancel" disabled={savingEdit} onClick={() => setEditModalOpen(false)}>
            Cancel
          </Button>,
          <Button
            key="submit"
            type="primary"
            loading={savingEdit}
            onClick={handleSaveEditOrder}
            style={{ borderRadius: '8px', background: '#4F46E5', fontWeight: 600 }}
          >
            Save Changes & Update Order
          </Button>,
        ]}
      >
        <Alert
          message="Order Product Modification Notice"
          description="SR Admins and Managers can add new items, modify quantities, change line types (Regular / FOC / Sample), or remove products before order confirmation. Every modification and the reason will be recorded in the order status history timeline."
          type="info"
          showIcon
          icon={<InfoCircleOutlined />}
          style={{ marginBottom: '16px', borderRadius: '8px' }}
        />

        <Form
          form={editForm}
          layout="vertical"
          onValuesChange={handleEditFormChange}
        >
          <Form.Item
            name="reason"
            label={<Text strong>Reason for Modification <span style={{ color: '#ef4444' }}>*</span> (Logged in Status History)</Text>}
            rules={[{ required: true, message: 'Please provide a clear reason for modifying order products' }]}
          >
            <Input.TextArea
              rows={2}
              placeholder="e.g. Customer requested substitution of PRD-001 with PRD-002, added 2 sample boxes, adjusted quantities..."
              style={{ borderRadius: '8px' }}
            />
          </Form.Item>

          <Divider style={{ margin: '12px 0 16px 0' }} />

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <Title level={5} style={{ margin: 0, fontWeight: 600 }}>Order Products List</Title>
            <Text type="secondary" style={{ fontSize: '12px' }}>
              Select item type: Regular (billed), FOC (Free of Charge), or Sample (Doctor/Clinic sample)
            </Text>
          </div>

          <Form.List name="items">
            {(fields, { add, remove }) => (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: '260px 100px 80px 110px 110px 40px', gap: '8px', marginBottom: '8px', padding: '0 4px' }}>
                  <Text type="secondary" style={{ fontSize: '12px', fontWeight: 600 }}>Product</Text>
                  <Text type="secondary" style={{ fontSize: '12px', fontWeight: 600 }}>Type</Text>
                  <Text type="secondary" style={{ fontSize: '12px', fontWeight: 600 }}>Qty</Text>
                  <Text type="secondary" style={{ fontSize: '12px', fontWeight: 600 }}>Unit Price</Text>
                  <Text type="secondary" style={{ fontSize: '12px', fontWeight: 600, textAlign: 'right' }}>Total</Text>
                  <span></span>
                </div>

                {fields.map(({ key, name, ...restField }) => {
                  const currentItem = editForm.getFieldValue(['items', name]);
                  const itemType = currentItem?.itemType || 'Regular';
                  const qty = Number(currentItem?.quantity) || 0;
                  const price = itemType === 'Regular' ? (Number(currentItem?.unitPrice) || 0) : 0;
                  const lineTotal = qty * price;

                  return (
                    <div
                      key={key}
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '260px 100px 80px 110px 110px 40px',
                        gap: '8px',
                        alignItems: 'center',
                        marginBottom: '8px',
                        background: '#f8fafc',
                        padding: '6px 8px',
                        borderRadius: '8px',
                        border: '1px solid #e2e8f0',
                      }}
                    >
                      <Form.Item
                        {...restField}
                        name={[name, 'productId']}
                        rules={[{ required: true, message: 'Select product' }]}
                        style={{ margin: 0 }}
                      >
                        <Select
                          showSearch
                          placeholder="Select product..."
                          optionFilterProp="label"
                          loading={productsLoading}
                          filterOption={(input, option) =>
                            String(option?.label ?? '').toLowerCase().includes(input.toLowerCase().trim())
                          }
                          onChange={(val) => {
                            const p = catalogProducts.find(x => x.id === val);
                            if (p) {
                              const currentT = editForm.getFieldValue(['items', name, 'itemType']) || 'Regular';
                              editForm.setFieldValue(['items', name, 'productName'], p.name);
                              editForm.setFieldValue(['items', name, 'sku'], p.sku || p.code || '');
                              if (currentT === 'Regular') {
                                editForm.setFieldValue(['items', name, 'unitPrice'], Number(p.sellingPrice) || 0);
                              } else {
                                editForm.setFieldValue(['items', name, 'unitPrice'], 0);
                              }
                              handleEditFormChange();
                            }
                          }}
                          style={{ width: '100%' }}
                        >
                          {catalogProducts.map(p => (
                            <Select.Option key={p.id} value={p.id} label={`${p.name} (${p.sku || p.code})`}>
                              {p.name} ({p.sku || p.code}) — {Number(p.sellingPrice).toLocaleString()} K
                            </Select.Option>
                          ))}
                        </Select>
                      </Form.Item>

                      <Form.Item
                        {...restField}
                        name={[name, 'itemType']}
                        style={{ margin: 0 }}
                        initialValue="Regular"
                      >
                        <Select
                          style={{ width: '100%' }}
                          onChange={(val) => {
                            const pId = editForm.getFieldValue(['items', name, 'productId']);
                            const p = catalogProducts.find(x => x.id === pId);
                            if (val === 'Regular') {
                              editForm.setFieldValue(['items', name, 'unitPrice'], Number(p?.sellingPrice) || 0);
                            } else {
                              editForm.setFieldValue(['items', name, 'unitPrice'], 0);
                            }
                            handleEditFormChange();
                          }}
                        >
                          <Select.Option value="Regular">Regular</Select.Option>
                          <Select.Option value="FOC">FOC</Select.Option>
                          <Select.Option value="Sample">Sample</Select.Option>
                        </Select>
                      </Form.Item>

                      <Form.Item
                        {...restField}
                        name={[name, 'quantity']}
                        rules={[{ required: true, message: 'Qty' }]}
                        style={{ margin: 0 }}
                      >
                        <InputNumber
                          min={1}
                          style={{ width: '100%', borderRadius: '6px' }}
                          onChange={handleEditFormChange}
                        />
                      </Form.Item>

                      <Form.Item
                        {...restField}
                        name={[name, 'unitPrice']}
                        style={{ margin: 0 }}
                      >
                        <InputNumber
                          min={0}
                          addonAfter="K"
                          disabled={itemType !== 'Regular'}
                          style={{ width: '100%', borderRadius: '6px' }}
                          onChange={handleEditFormChange}
                        />
                      </Form.Item>

                      <div style={{ textAlign: 'right', fontWeight: 600, fontSize: '13px' }}>
                        {lineTotal.toLocaleString()} K
                      </div>

                      <div style={{ textAlign: 'center' }}>
                        <Button
                          type="text"
                          danger
                          icon={<DeleteOutlined />}
                          onClick={() => {
                            remove(name);
                            setTimeout(handleEditFormChange, 0);
                          }}
                        />
                      </div>
                    </div>
                  );
                })}

                <Button
                  type="dashed"
                  icon={<PlusOutlined />}
                  onClick={() => {
                    add({ itemType: 'Regular', quantity: 1, unitPrice: 0 });
                    setTimeout(handleEditFormChange, 0);
                  }}
                  block
                  style={{ marginTop: '8px', borderRadius: '8px', borderColor: '#818cf8', color: '#4f46e5' }}
                >
                  + Add Product Line
                </Button>
              </>
            )}
          </Form.List>

          <Divider style={{ margin: '16px 0' }} />

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="deliveryAddress" label="Delivery Address">
                <Input placeholder="Update delivery address..." style={{ borderRadius: '8px' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="phone" label="Contact Phone">
                <Input placeholder="Update contact phone..." style={{ borderRadius: '8px' }} />
              </Form.Item>
            </Col>
          </Row>

          <div
            style={{
              marginTop: '12px',
              padding: '12px 16px',
              background: '#f1f5f9',
              borderRadius: '8px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <div>
              <Text type="secondary" style={{ fontSize: '12px' }}>Recalculated Order Net Amount</Text>
              <div style={{ fontSize: '11px', color: '#64748b' }}>
                FOC & Sample products are zero-rated. Regular items subtotal: {editCalculatedTotals.subtotal.toLocaleString()} K
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <Text strong style={{ fontSize: '20px', color: '#4f46e5' }}>
                {editCalculatedTotals.total.toLocaleString()} {CURRENCY.symbol}
              </Text>
            </div>
          </div>
        </Form>
      </Modal>
    </div>
  );
};
