// db-config.js â€” Complete POS Configuration, Security & Supabase Client
const STORE_NAME = "My Store";
const STORE_ADDRESS = "Main Market, Maharashtra, India";
const STORE_GSTIN = "27AABCU9603R1ZM"; // <-- Replace with your GSTIN or leave blank ""
const MERCHANT_UPI_ID = "yourname@okicici"; // <-- Replace with your UPI ID
const REVIEW_URL = "https://g.page/r/YOUR_GOOGLE_REVIEW_LINK/review";

const SUPABASE_URL = "https://YOUR_PROJECT_ID.supabase.co"; // <-- PASTE SUPABASE PROJECT URL
const SUPABASE_ANON_KEY = "YOUR_SUPABASE_ANON_KEY"; // <-- PASTE SUPABASE ANON KEY

// Security PINs & RLS Header Secret (Must match 'x-store-key' in schema.sql)
const OWNER_PIN = "1234"; // Owner PIN (Access to Inventory, Purchases, Summary & Profit)
const STAFF_PIN = "0000"; // Staff PIN (Access to Billing & Scan/Add only)
const STORE_SECRET_HEADER = "STORE_SECRET_2026";

function getHeaders(includeSecret = true) {
  const h = {
    "apikey": SUPABASE_ANON_KEY,
    "Authorization": `Bearer ${SUPABASE_ANON_KEY}`,
    "Content-Type": "application/json"
  };
  if (includeSecret) h["x-store-key"] = STORE_SECRET_HEADER;
  return h;
}

// Role-Based PIN Gate ('staff' allows both Staff & Owner; 'owner' allows Owner only)
function enforceSecurity(requiredRole = "staff") {
  const currentRole = sessionStorage.getItem("pos_role");
  if (requiredRole === "owner" && currentRole === "owner") return true;
  if (requiredRole === "staff" && (currentRole === "staff" || currentRole === "owner")) return true;

  document.body.style.display = "none";
  setTimeout(() => {
    const label = requiredRole === "owner" ? "OWNER PIN" : "STAFF or OWNER PIN";
    const entered = prompt(`ðŸ”’ Restricted Page
Enter ${label} to continue:`);
    if (entered === OWNER_PIN) {
      sessionStorage.setItem("pos_role", "owner");
      document.body.style.display = "block";
    } else if (requiredRole === "staff" && entered === STAFF_PIN) {
      sessionStorage.setItem("pos_role", "staff");
      document.body.style.display = "block";
    } else {
      alert("âŒ Incorrect PIN! Access Denied.");
      window.location.href = "billing.html";
    }
  }, 50);
  return false;
}

function logoutRole() {
  sessionStorage.removeItem("pos_role");
  location.reload();
}

const DB = {
  async getItem(barcode) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/products?barcode=eq.${encodeURIComponent(barcode)}`, {
      headers: getHeaders(false)
    });
    const rows = await res.json();
    if (!rows || rows.length === 0) return null;
    const r = rows[0];
    return {
      barcode: r.barcode,
      description: r.description,
      costPrice: Number(r.cost_price) || 0,
      price: Number(r.price) || 0,
      gstRate: Number(r.gst_rate) || 0,
      stock: Number(r.stock) || 0,
      updatedAt: r.updated_at
    };
  },

  async getAllItems() {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/products?select=*`, { headers: getHeaders(false) });
    const rows = await res.json();
    const map = {};
    (rows || []).forEach(r => {
      map[r.barcode] = {
        barcode: r.barcode,
        description: r.description,
        costPrice: Number(r.cost_price) || 0,
        price: Number(r.price) || 0,
        gstRate: Number(r.gst_rate) || 0,
        stock: Number(r.stock) || 0,
        updatedAt: r.updated_at
      };
    });
    return map;
  },

  async saveItem(barcode, itemData) {
    await fetch(`${SUPABASE_URL}/rest/v1/products`, {
      method: "POST",
      headers: { ...getHeaders(true), "Prefer": "resolution=merge-duplicates" },
      body: JSON.stringify({
        barcode,
        description: itemData.description,
        cost_price: itemData.costPrice || 0,
        price: itemData.price || 0,
        gst_rate: itemData.gstRate || 0,
        stock: itemData.stock || 0,
        updated_at: new Date().toISOString()
      })
    });
  },

  async updateItem(barcode, partialData) {
    const payload = { updated_at: new Date().toISOString() };
    if (partialData.description !== undefined) payload.description = partialData.description;
    if (partialData.costPrice !== undefined) payload.cost_price = partialData.costPrice;
    if (partialData.price !== undefined) payload.price = partialData.price;
    if (partialData.gstRate !== undefined) payload.gst_rate = partialData.gstRate;
    if (partialData.stock !== undefined) payload.stock = partialData.stock;

    await fetch(`${SUPABASE_URL}/rest/v1/products?barcode=eq.${encodeURIComponent(barcode)}`, {
      method: "PATCH",
      headers: getHeaders(true),
      body: JSON.stringify(payload)
    });
  },

  // Customer Directory Methods
  async getCustomer(phone) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/customers?phone=eq.${encodeURIComponent(phone)}`, {
      headers: getHeaders(true)
    });
    const rows = await res.json();
    return rows && rows.length > 0 ? rows[0] : null;
  },

  async getAllCustomers() {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/customers?select=*&order=total_spent.desc`, {
      headers: getHeaders(true)
    });
    return (await res.json()) || [];
  },

  async upsertCustomer(phone, name, billTotal) {
    const existing = await this.getCustomer(phone);
    const totalSpent = (existing ? Number(existing.total_spent) : 0) + Number(billTotal);
    const visitCount = (existing ? Number(existing.visit_count) : 0) + 1;

    await fetch(`${SUPABASE_URL}/rest/v1/customers`, {
      method: "POST",
      headers: { ...getHeaders(true), "Prefer": "resolution=merge-duplicates" },
      body: JSON.stringify({
        phone,
        name: name || (existing ? existing.name : "Walk-in Customer"),
        total_spent: totalSpent,
        visit_count: visitCount,
        last_visit: new Date().toISOString()
      })
    });
  },

  // Sales Methods
  async recordSale(billId, s) {
    await fetch(`${SUPABASE_URL}/rest/v1/sales`, {
      method: "POST",
      headers: { ...getHeaders(true), "Prefer": "resolution=merge-duplicates" },
      body: JSON.stringify({
        bill_id: billId,
        customer_phone: s.customerPhone,
        customer_name: s.customerName,
        timestamp: s.timestamp,
        subtotal: s.subtotal,
        discount: s.discount,
        cgst: s.cgst,
        sgst: s.sgst,
        total: s.total,
        profit: s.profit,
        payment_status: s.paymentStatus || "Paid",
        payment_mode: s.paymentMode || "UPI",
        items: s.items
      })
    });
  },

  async updateSale(billId, partialData) {
    const payload = {};
    if (partialData.paymentStatus !== undefined) payload.payment_status = partialData.paymentStatus;
    if (partialData.paymentMode !== undefined) payload.payment_mode = partialData.paymentMode;

    await fetch(`${SUPABASE_URL}/rest/v1/sales?bill_id=eq.${encodeURIComponent(billId)}`, {
      method: "PATCH",
      headers: getHeaders(true),
      body: JSON.stringify(payload)
    });
  },

  async getSaleById(billId) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/sales?bill_id=eq.${encodeURIComponent(billId)}`, {
      headers: getHeaders(false)
    });
    const rows = await res.json();
    if (!rows || rows.length === 0) return null;
    const r = rows[0];
    return {
      billId: r.bill_id,
      customerPhone: r.customer_phone,
      customerName: r.customer_name,
      timestamp: r.timestamp,
      subtotal: Number(r.subtotal) || 0,
      discount: Number(r.discount) || 0,
      cgst: Number(r.cgst) || 0,
      sgst: Number(r.sgst) || 0,
      total: Number(r.total) || 0,
      profit: Number(r.profit) || 0,
      paymentStatus: r.payment_status,
      paymentMode: r.payment_mode,
      items: r.items
    };
  },

  async getAllSales() {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/sales?select=*`, { headers: getHeaders(false) });
    const rows = await res.json();
    const map = {};
    (rows || []).forEach(r => {
      map[r.bill_id] = {
        billId: r.bill_id,
        customerPhone: r.customer_phone,
        customerName: r.customer_name,
        timestamp: r.timestamp,
        subtotal: Number(r.subtotal) || 0,
        discount: Number(r.discount) || 0,
        cgst: Number(r.cgst) || 0,
        sgst: Number(r.sgst) || 0,
        total: Number(r.total) || 0,
        profit: Number(r.profit) || 0,
        paymentStatus: r.payment_status,
        paymentMode: r.payment_mode,
        items: r.items
      };
    });
    return map;
  },

  // Purchase Methods
  async recordPurchase(p) {
    await fetch(`${SUPABASE_URL}/rest/v1/purchases`, {
      method: "POST",
      headers: getHeaders(true),
      body: JSON.stringify({
        purchase_id: p.purchaseId,
        timestamp: p.timestamp,
        supplier: p.supplier,
        code: p.code,
        description: p.description,
        qty: p.qty,
        unit_cost: p.unitCost,
        total_cost: p.totalCost,
        payment_status: p.paymentStatus,
        payment_mode: p.paymentMode
      })
    });
  },

  async getAllPurchases() {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/purchases?select=*`, { headers: getHeaders(true) });
    const rows = await res.json();
    const map = {};
    (rows || []).forEach(r => {
      map[r.purchase_id] = {
        purchaseId: r.purchase_id,
        timestamp: r.timestamp,
        supplier: r.supplier,
        code: r.code,
        description: r.description,
        qty: Number(r.qty) || 0,
        unitCost: Number(r.unit_cost) || 0,
        totalCost: Number(r.total_cost) || 0,
        paymentStatus: r.payment_status,
        paymentMode: r.payment_mode
      };
    });
    return map;
  }
};
