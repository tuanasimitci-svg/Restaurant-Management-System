"""Admin dashboard snapshot. One SELECT statement; no schema/data writes."""
from .db import all_rows,transaction
from flask import jsonify


def dashboard_sql(recognized_order):
    # UNION combines text originating from connection literals, DATE/CAST and
    # columns with independent collations. Normalize projections only; never
    # ALTER the database, source columns, grouping or connection-wide settings.
    # The DB connector explicitly uses utf8mb4, so CHAR casts convert to utf8mb4.
    def text(expression):
        return f"CAST({expression} AS CHAR) COLLATE utf8mb4_unicode_ci"
    return f"""WITH eligible AS (
            SELECT o.order_id,o.total_amount,o.closed_at FROM Orders o WHERE {recognized_order}
        ), period_payments AS (
            SELECT p.*,t.table_number FROM Payments p
            LEFT JOIN Orders o ON o.order_id=p.order_id
            LEFT JOIN Restaurant_Tables t ON t.table_id=o.table_id
            WHERE p.paid_at >= %s AND p.paid_at < %s
        ), ranked_items AS (
            SELECT m.menu_item_id,m.item_name,m.item_name_tr,SUM(i.quantity) AS units,
                SUM(i.quantity*i.unit_price) AS revenue
            FROM eligible o JOIN Order_Items i ON i.order_id=o.order_id
            JOIN Menu_Items m ON m.menu_item_id=i.menu_item_id
            GROUP BY m.menu_item_id,m.item_name,m.item_name_tr
            ORDER BY units DESC,revenue DESC,m.menu_item_id LIMIT 5
        ), recent AS (
            SELECT * FROM period_payments ORDER BY paid_at DESC,payment_id DESC LIMIT 5
        )
        SELECT 'summary' AS kind,{text("''")} AS label,COALESCE(SUM(total_amount),0) AS amount,
            COUNT(*) AS quantity,NULL AS identifier,{text("''")} AS detail,NULL AS occurred_at FROM eligible
        UNION ALL SELECT 'average',{text("''")},COALESCE(ROUND(AVG(total_amount),2),0),0,NULL,{text("''")},NULL FROM eligible
        UNION ALL SELECT 'collection',{text("''")},COALESCE(SUM(amount),0),COUNT(*),NULL,{text("''")},NULL FROM period_payments
        UNION ALL SELECT 'category',{text('m.category')},SUM(i.quantity*i.unit_price),0,NULL,{text("''")},NULL
            FROM eligible o JOIN Order_Items i ON i.order_id=o.order_id
            JOIN Menu_Items m ON m.menu_item_id=i.menu_item_id GROUP BY m.category
        UNION ALL SELECT 'daily',{text('DATE(closed_at)')},SUM(total_amount),COUNT(*),NULL,{text("''")},NULL
            FROM eligible GROUP BY DATE(closed_at)
        UNION ALL SELECT 'item',{text('item_name')},revenue,units,menu_item_id,{text("COALESCE(item_name_tr,'')")},NULL FROM ranked_items
        UNION ALL SELECT 'payment',{text('table_number')},amount,0,payment_id,{text('method')},paid_at FROM recent
        """


def register_dashboard_routes(api,report_range,recognized_order):
    @api.get('/reports/dashboard')
    @transaction
    def dashboard_report(c):
        start,end=report_range()
        rows=all_rows(c,dashboard_sql(recognized_order),(start,end,start,end))
        summary={};categories=[];daily=[];items=[];payments=[]
        for row in rows:
            kind=row['kind']
            if kind=='summary':summary.update(total_revenue=row['amount'],order_count=int(row['quantity']))
            elif kind=='average':summary['average_order_amount']=row['amount']
            elif kind=='collection':summary['collected_amount']=row['amount']
            elif kind=='category':categories.append(dict(category=row['label'],revenue=row['amount']))
            elif kind=='daily':daily.append(dict(sales_date=str(row['label']),sales_amount=row['amount'],order_count=int(row['quantity'])))
            elif kind=='item':items.append(dict(menu_item_id=row['identifier'],item_name=row['label'],item_name_tr=row['detail'] or None,quantity_sold=int(row['quantity']),item_revenue=row['amount']))
            elif kind=='payment':payments.append(dict(payment_id=row['identifier'],table_number=row['label'],amount=row['amount'],method=row['detail'],paid_at=row['occurred_at']))
        return jsonify(data=dict(summary=summary,categories=sorted(categories,key=lambda r:(-r['revenue'],r['category'])),
            daily=sorted(daily,key=lambda r:r['sales_date']),
            top_items=sorted(items,key=lambda r:(-r['quantity_sold'],-r['item_revenue'],r['menu_item_id'])),
            recent_payments=sorted(payments,key=lambda r:(str(r['paid_at']),r['payment_id']),reverse=True)))
