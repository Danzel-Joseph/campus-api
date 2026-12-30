/* Show contact phone numbers only for accepted orders, using the database helper. */

(function () {
  const ACCEPTED = new Set(['accepted', 'picked_up', 'delivered']);

  window.attachOrderContact = function (card, order, which) {
    if (!ACCEPTED.has(order.status)) return;

    const fields = which === 'both'
      ? [['seller_phone', 'Seller phone: '], ['buyer_phone', 'Buyer phone: ']]
      : which === 'buyer_phone'
        ? [['buyer_phone', 'Buyer phone: ']]
        : [['seller_phone', 'Seller phone: ']];

    sb.rpc('order_contact', { p_order_id: order.id }).then(({ data }) => {
      const row = data && data[0];
      if (!row) return;
      for (const [field, label] of fields) {
        const phone = row[field];
        if (!phone) continue;
        const el = document.createElement('div');
        el.className = 'muted order-contact';
        const link = document.createElement('a');
        link.href = 'tel:' + phone.replace(/[^\d+]/g, '');
        link.textContent = phone;
        el.append(label, link);
        card.append(el);
      }
    }).catch(() => { /* contact is optional */ });
  };
})();
