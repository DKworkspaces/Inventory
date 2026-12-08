// db-config.js — Complete POS Configuration, Security, localStorage Client & Temp Seed Data
const STORE_NAME = "My Store";
const STORE_ADDRESS = "Main Market, Maharashtra, India";
const STORE_GSTIN = "27AABCU9603R1ZM"; // <-- Replace with your GSTIN or leave blank ""
const MERCHANT_UPI_ID = "yourname@okicici"; // <-- Replace with your UPI ID
const REVIEW_URL = "https://g.page";

// Security PINs
const OWNER_PIN = "1234"; // Owner PIN (Access to Inventory, Purchases, Summary & Profit)
const STAFF_PIN = "0000"; // Staff PIN (Access to Billing & Scan/Add only)

// Role-Based PIN Gate ('staff' allows both Staff & Owner; 'owner' allows Owner only)
function enforceSecurity(requiredRole = "staff") {
  const currentRole = sessionStorage.getItem("pos_role");
  if (requiredRole === "owner" && currentRole === "owner") return true;
  if (requiredRole === "staff" && (currentRole === "staff" || currentRole === "owner")) return true;

  document.body.style.display = "none";
  setTimeout(() => {
    const label = requiredRole === "owner" ? "OWNER PIN" : "STAFF or OWNER PIN";
    const entered = prompt(`🔒 Restricted Page\nEnter ${label} to continue:`);
    if (entered === OWNER_PIN) {
      sessionStorage.setItem("pos_role", "owner");
      document.body.style.display = "block";
    } else if (requiredRole === "staff" && entered === STAFF_PIN) {
      sessionStorage.setItem("pos_role", "staff");
      document.body.style.display = "block";
    } else {
      alert("❌ Incorrect PIN! Access Denied.");
      window.location.href = "billing.html";
    }
  }, 50);
  return false;
}

function logoutRole() {
  sessionStorage.removeItem("pos_role");
  location.reload();
}

// LocalStorage Helper
const STORAGE_KEYS = {
  PRODUCTS: "pos_products",
  CUSTOMERS: "pos_customers",
  SALES: "pos_sales",
  PURCHASES: "pos_purchases"
};

function readStore(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) || {};
  } catch (e) {
    return {};
  }
}

function writeStore(key, data) {
  localStorage.setItem(key, JSON.stringify(data));
}

const DB = {
  // Product Methods
  async getItem(barcode) {
    const products = readStore(STORAGE_KEYS.PRODUCTS);
    return products[barcode] || null;
  },

  async getAllItems() {
    return readStore(STORAGE_KEYS.PRODUCTS);
  },

  async saveItem(barcode, itemData) {
    const products = readStore(STORAGE_KEYS.PRODUCTS);
    products[barcode] = {
      barcode,
      description: itemData.description,
      costPrice: Number(itemData.costPrice) || 0,
      price: Number(itemData.price) || 0,
      gstRate: Number(itemData.gstRate) || 0,
      stock: Number(itemData.stock) || 0,
      updatedAt: new Date().toISOString()
    };
    writeStore(STORAGE_KEYS.PRODUCTS, products);
  },

  async updateItem(barcode, partialData) {
    const products = readStore(STORAGE_KEYS.PRODUCTS);
    if (!products[barcode]) return;

    products[barcode] = {
      ...products[barcode],
      ...(partialData.description !== undefined && { description: partialData.description }),
      ...(partialData.costPrice !== undefined && { costPrice: Number(partialData.costPrice) }),
      ...(partialData.price !== undefined && { price: Number(partialData.price) }),
      ...(partialData.gstRate !== undefined && { gstRate: Number(partialData.gstRate) }),
      ...(partialData.stock !== undefined && { stock: Number(partialData.stock) }),
      updatedAt: new Date().toISOString()
    };
    writeStore(STORAGE_KEYS.PRODUCTS, products);
  },

  // Customer Directory Methods
  async getCustomer(phone) {
    const customers = readStore(STORAGE_KEYS.CUSTOMERS);
    return customers[phone] || null;
  },

  async getAllCustomers() {
    const customers = readStore(STORAGE_KEYS.CUSTOMERS);
    return Object.values(customers).sort((a, b) => Number(b.total_spent) - Number(a.total_spent));
  },

  async upsertCustomer(phone, name, billTotal) {
    const customers = readStore(STORAGE_KEYS.CUSTOMERS);
    const existing = customers[phone] || null;
    const totalSpent = (existing ? Number(existing.total_spent) : 0) + Number(billTotal);
    const visitCount = (existing ? Number(existing.visit_count) : 0) + 1;

    customers[phone] = {
      phone,
      name: name || (existing ? existing.name : "Walk-in Customer"),
      total_spent: totalSpent,
      visit_count: visitCount,
      last_visit: new Date().toISOString()
    };
    writeStore(STORAGE_KEYS.CUSTOMERS, customers);
  },

  // Sales Methods
  async recordSale(billId, s) {
    const sales = readStore(STORAGE_KEYS.SALES);
    sales[billId] = {
      billId: billId,
      customerPhone: s.customerPhone,
      customerName: s.customerName,
      timestamp: s.timestamp,
      subtotal: Number(s.subtotal) || 0,
      discount: Number(s.discount) || 0,
      cgst: Number(s.cgst) || 0,
      sgst: Number(s.sgst) || 0,
      total: Number(s.total) || 0,
      profit: Number(s.profit) || 0,
      paymentStatus: s.paymentStatus || "Paid",
      paymentMode: s.paymentMode || "UPI",
      items: s.items
    };
    writeStore(STORAGE_KEYS.SALES, sales);
  },

  async updateSale(billId, partialData) {
    const sales = readStore(STORAGE_KEYS.SALES);
    if (!sales[billId]) return;

    sales[billId] = {
      ...sales[billId],
      ...(partialData.paymentStatus !== undefined && { paymentStatus: partialData.paymentStatus }),
      ...(partialData.paymentMode !== undefined && { paymentMode: partialData.paymentMode })
    };
    writeStore(STORAGE_KEYS.SALES, sales);
  },

  async getSaleById(billId) {
    const sales = readStore(STORAGE_KEYS.SALES);
    return sales[billId] || null;
  },

  async getAllSales() {
    return readStore(STORAGE_KEYS.SALES);
  },

  // Purchase Methods
  async recordPurchase(p) {
    const purchases = readStore(STORAGE_KEYS.PURCHASES);
    purchases[p.purchaseId] = {
      purchaseId: p.purchaseId,
      timestamp: p.timestamp,
      supplier: p.supplier,
      code: p.code,
      description: p.description,
      qty: Number(p.qty) || 0,
      unitCost: Number(p.unitCost) || 0,
      totalCost: Number(p.totalCost) || 0,
      paymentStatus: p.paymentStatus,
      paymentMode: p.paymentMode
    };
    writeStore(STORAGE_KEYS.PURCHASES, purchases);
  },

  async getAllPurchases() {
    return readStore(STORAGE_KEYS.PURCHASES);
  },

  // Helper: Reset & Reload Temp Data anytime via browser console: DB.resetTestData()
  resetTestData() {
    Object.values(STORAGE_KEYS).forEach(k => localStorage.removeItem(k));
    seedTempData();
    location.reload();
  }
};

// Auto-seed temporary test data if localStorage is empty
function seedTempData() {
  const now = new Date().toISOString();

  if (Object.keys(readStore(STORAGE_KEYS.PRODUCTS)).length === 0) {
    writeStore(STORAGE_KEYS.PRODUCTS, {
      "890101": {
        barcode: "890101",
        description: "Test Item A (5% GST)",
        costPrice: 80,
        price: 100,
        gstRate: 5,
        stock: 50,
        updatedAt: now
      },
      "890102": {
        barcode: "890102",
        description: "Test Item B (12% GST)",
        costPrice: 150,
        price: 200,
        gstRate: 12,
        stock: 25,
        updatedAt: now
      },
      "890103": {
        barcode: "890103",
        description: "Test Item C (18% GST)",
        costPrice: 400,
        price: 500,
        gstRate: 18,
        stock: 10,
        updatedAt: now
      }
    });
  }

  if (Object.keys(readStore(STORAGE_KEYS.CUSTOMERS)).length === 0) {
    writeStore(STORAGE_KEYS.CUSTOMERS, {
      "9876543210": {
        phone: "9876543210",
        name: "Test Customer",
        total_spent: 210,
        visit_count: 1,
        last_visit: now
      }
    });
  }

  if (Object.keys(readStore(STORAGE_KEYS.SALES)).length === 0) {
    writeStore(STORAGE_KEYS.SALES, {
      "BILL-1001": {
        billId: "BILL-1001",
        customerPhone: "9876543210",
        customerName: "Test Customer",
        timestamp: now,
        subtotal: 200,
        discount: 0,
        cgst: 5,
        sgst: 5,
        total: 210,
        profit: 40,
        paymentStatus: "Paid",
        paymentMode: "UPI",
        items: [
          { barcode: "890101", description: "Test Item A (5% GST)", qty: 2, price: 100, gstRate: 5 }
        ]
      }
    });
  }

  if (Object.keys(readStore(STORAGE_KEYS.PURCHASES)).length === 0) {
    writeStore(STORAGE_KEYS.PURCHASES, {
      "PUR-1001": {
        purchaseId: "PUR-1001",
        timestamp: now,
        supplier: "Test Supplier",
        code: "890101",
        description: "Test Item A (5% GST)",
        qty: 50,
        unitCost: 80,
        totalCost: 4000,
        paymentStatus: "Paid",
        paymentMode: "UPI"
      }
    });
  }
}

seedTempData();
                       
