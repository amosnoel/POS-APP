from flask import Flask, request, jsonify
from flask_cors import CORS
import pymysql
from pymysql.cursors import DictCursor
import logging
import traceback
import pandas as pd
from flask import send_file
import io
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
import random
from decimal import Decimal

# import mariadb

app = Flask(__name__)

# Allow requests from localhost:5173
CORS(app)

# # Database connection function for mysql
def get_db_connection():
    return pymysql.connect(
        host="127.0.0.1",
        port=3306,
        user="root",
        password="1234",
        database="distdb",
        cursorclass=pymysql.cursors.DictCursor
    )

# #Databse connection function for mariadb
# def get_db_connection():
#     return pymysql.connect(
#         host="127.0.0.1",
#         port=3306,
#         user="root",
#         password="11111111",
#         database="distdb",
#         cursorclass=pymysql.cursors.DictCursor
#     )

# Login route
@app.route('/login', methods=['POST'])
def login():
    data = request.json
    username = data.get("username")
    password = data.get("password")

    conn = get_db_connection()
    cursor = conn.cursor()

    cursor.execute("SELECT Name, Role, ID, StoreID FROM users WHERE Name = %s AND Password = %s", (username, password))
    user = cursor.fetchone()

    if user:
        user_id = user["ID"]
        store_id = user["StoreID"]

        # Check if there's an open turn already
        cursor.execute("""
            SELECT TurnID FROM sales_turns 
            WHERE UserID = %s AND ClosedAt IS NULL
        """, (user_id,))
        existing_turn = cursor.fetchone()

        if existing_turn:
            turn_id = existing_turn["TurnID"]
        else:
            # Insert a new turn
            cursor.execute("""
                INSERT INTO sales_turns (UserID, StoreID, OpenedAt, Balance, Status, ALL_Balance)
                VALUES (%s, %s, NOW(), 0, 'Open', 0)
            """, (user_id, store_id))
            conn.commit()

            # Fetch the TurnID of the new turn
            cursor.execute("""
                SELECT TurnID FROM sales_turns
                WHERE UserID = %s AND ClosedAt IS NULL
                ORDER BY OpenedAt DESC LIMIT 1
            """, (user_id,))
            new_turn = cursor.fetchone()
            turn_id = new_turn["TurnID"] if new_turn else None

        return jsonify({
            "authenticated": True,
            "Role": user["Role"],
            "Name": user["Name"],
            "ID": user["ID"],
            "StoreID": user["StoreID"],
            "TurnID": turn_id
        })

    return jsonify({"authenticated": False, "message": "Invalid credentials"}), 401



@app.route('/balance', methods=['GET'])
def get_total_balance():
    try:
        connection = get_db_connection()
        with connection.cursor() as cursor:
            sql = "SELECT SUM(Balance) AS total_balance FROM stores"
            cursor.execute(sql)
            result = cursor.fetchone()
            total = result['total_balance'] or 0
        connection.close()
        return jsonify(total)
    except Exception as e:
        return jsonify({"error": str(e)}), 500
    
@app.route('/ALL_balance', methods=['GET'])
def get_total_ALLbalance():
    try:
        connection = get_db_connection()
        with connection.cursor() as cursor:
            sql = "SELECT SUM(ALL_Balance) AS total_ALL_balance FROM stores"
            cursor.execute(sql)
            result = cursor.fetchone()
            total = result['total_ALL_balance'] or 0
        connection.close()
        return jsonify(total)
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/stores', methods=['GET'])
def get_stores_bal():
    conn = get_db_connection()
    cursor = conn.cursor()  # Ensures we get results as dictionaries
    
    cursor.execute('SELECT * FROM stores')
    stores = cursor.fetchall()

    cursor.close()
    conn.close()

    if not stores:
        return jsonify({"error": "No stores found"}), 404

    return jsonify(stores), 200  # Return store data with a 200 status

@app.route('/stores', methods=['POST'])
def add_store():
    data = request.json
    store_name = data.get("storeName")
    location = data.get("location")
    balance = data.get("balance", 0)  # Default balance to 0 if not provided

    if not store_name or not location:
        return jsonify({"error": "Store name and location are required"}), 400

    connection = get_db_connection()
    cursor = connection.cursor()

    try:
        cursor.execute(
            "INSERT INTO stores (StoreName, Location, Balance) VALUES (%s, %s, %s)", 
            (store_name, location, balance)
        )
        connection.commit()
        return jsonify({"message": "Store added successfully"}), 201
    except Exception as e:
        return jsonify({"error": str(e)}), 500
    finally:
        connection.close()


@app.route('/users', methods=['GET'])
def get_users():
    try:
        connection = get_db_connection()
        cursor = connection.cursor()

        query = """
        SELECT users.*, stores.StoreName, stores.Location 
        FROM users 
        JOIN stores ON users.StoreID = stores.StoreID
        """
        cursor.execute(query)
        users = cursor.fetchall()

        return jsonify(users)

    except Exception as e:
        print("Error:", e)  # Logs the error in the console
        return jsonify({"error": str(e)}), 500

    finally:
        cursor.close()

@app.route('/users', methods=['POST'])
def add_user():
    data = request.json
    connection = get_db_connection()
    cursor = connection.cursor()

    query = "INSERT INTO users (Name, Phone, Email, Role, Password, StoreID) VALUES (%s, %s, %s, %s, %s, %s)"
    cursor.execute(query, (data['name'], data['phone'], data['email'], data['role'], data['password'], data['StoreID']))

    connection.commit()
    cursor.close()
    connection.close()

    return jsonify({"message": "User added successfully"}), 201

# DELETE USER ENDPOINT
@app.route('/users/<int:user_id>', methods=['DELETE'])
def delete_user(user_id):
    conn = get_db_connection()
    cursor = conn.cursor()

    # Check if user exists
    cursor.execute("SELECT * FROM users WHERE ID = %s", (user_id,))
    user = cursor.fetchone()
    
    if not user:
        conn.close()
        return jsonify({"error": "User not found"}), 404

    # Delete user
    cursor.execute("DELETE FROM users WHERE ID = %s", (user_id,))
    conn.commit()
    conn.close()
    
    return jsonify({"message": "User deleted successfully"}), 200

# DELETE USER ENDPOINT
@app.route('/stores/<int:StoreID>', methods=['DELETE'])
def delete_store(StoreID):
    conn = get_db_connection()
    cursor = conn.cursor()

    # Check if user exists
    cursor.execute("SELECT * FROM stores WHERE StoreID = %s", (StoreID,))
    user = cursor.fetchone()
    
    if not user:
        conn.close()
        return jsonify({"error": "User not found"}), 404

    # Delete user
    cursor.execute("DELETE FROM stores WHERE StoreID = %s", (StoreID,))
    conn.commit()
    conn.close()
    
    return jsonify({"message": "User deleted successfully"}), 200

#Supply endpoint
@app.route('/supply', methods=['GET'])
def get_supply():
    try:
        connection = get_db_connection()
        cursor = connection.cursor()

        query = """
        SELECT * FROM supply;
        """
        cursor.execute(query)
        users = cursor.fetchall()

        return jsonify(users)

    except Exception as e:
        print("Error:", e)  # Logs the error in the console
        return jsonify({"error": str(e)}), 500

    finally:
        cursor.close()

@app.route('/supply', methods=['POST'])
def add_supply():
    data = request.json
    supplier_name = data['supplierName']
    supply_value = data['supplyValue']
    supply_currency = data['supplyCurrency']
    store_id = data['storeSupplied']
    date = data['date']
    products = data['products']

    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        # Insert supply record
        cursor.execute("INSERT INTO supply (SupplierName, SupplyValue, SupplyCurrency, StoreID, DATE, AmountDue, AmountPaid, SupplyStat) VALUES (%s, %s, %s, %s, NOW(), %s, %s, %s)",
                       (supplier_name, supply_value, supply_currency, store_id, supply_value, 0, "unpaid"))
        supply_id = cursor.lastrowid  # Get newly inserted supply ID

        # Insert products linked to the supply
        for product in products:
            cursor.execute("INSERT INTO products (Name, Price, Currency, Color, Storage, StoreID, SupplierID, SalePrice) VALUES (%s, %s, %s, %s, %s, %s, %s, %s)",
                           (product['name'], product['price'], product['currency'], product['color'], product['storage'], store_id, supply_id, product['sale_price']))
        for product in products:
            cursor.execute("INSERT INTO supply_products (Name, Price, Currency, Color, Storage, StoreID, SupplierID) VALUES (%s, %s, %s, %s, %s, %s, %s)",
                           (product['name'], product['price'], product['currency'], product['color'], product['storage'], store_id, supply_id))

        conn.commit()
        return jsonify({"message": "Supply and products added successfully"}), 201

    except Exception as e:
        conn.rollback()
        traceback.print_exc()  # This will print the full error trace to the console
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close()
        conn.close()    

# Route to get products by supplier name
@app.route("/supply-products", methods=["GET"])
def get_products_by_supplier():
    supplier_name = request.args.get("supplier")

    if not supplier_name:
        return jsonify({"error": "Supplier name is required"}), 400

    conn = get_db_connection()
    cursor = conn.cursor()

    query = """
        SELECT * FROM supply_products WHERE SupplierID = %s
    """
    
    cursor.execute(query, (supplier_name,))
    products = cursor.fetchall()

    cursor.close()
    conn.close()

    return jsonify(products)

@app.route("/supply-amount-due", methods=["GET"])
def get_dueamount_by_supplier():
    supplier_name = request.args.get("supplier")

    if not supplier_name:
        return jsonify({"error": "Supplier name is required"}), 400

    conn = get_db_connection()
    cursor = conn.cursor()

    query = """
        SELECT AmountDue from supply
        WHERE ID = %s;
    """
    
    cursor.execute(query, (supplier_name,))
    products = cursor.fetchall()

    cursor.close()
    conn.close()

    return jsonify(products)

@app.route('/supply-samount-paid', methods=['POST'])
def update_amount_paid():
    try:
        supplier_id = request.args.get('supplier')
        store_id = request.args.get('store')
        data = request.get_json()
        amount_paid = data.get('amountPaid')

        if not supplier_id or not store_id or amount_paid is None:
            return jsonify({"error": "Supplier ID, store ID and amountPaid are required"}), 400

        try:
            amount_paid = float(amount_paid)
        except ValueError:
            return jsonify({"error": "Invalid amountPaid value"}), 400

        connection = get_db_connection()
        with connection.cursor() as cursor:
            # 1. Fetch the currency of the supply
            cursor.execute("SELECT AmountPaid, AmountDue, SupplyCurrency FROM supply WHERE ID = %s", (supplier_id,))
            supply = cursor.fetchone()
            if not supply:
                return jsonify({"error": "Supplier not found"}), 404

            current_amount_paid = float(supply["AmountPaid"])
            current_amount_due = float(supply["AmountDue"])
            currency = supply["SupplyCurrency"]

            new_amount_due = current_amount_due - amount_paid
            if new_amount_due < 0:
                return jsonify({"error": "Amount paid exceeds amount due"}), 400

            # 2. Fetch the store balances
            cursor.execute("SELECT Balance, ALL_Balance FROM stores WHERE StoreID = %s", (store_id,))
            store = cursor.fetchone()
            if not store:
                return jsonify({"error": "Store not found"}), 404

            store_balance = float(store["Balance"])
            store_all_balance = float(store["ALL_Balance"])

            # 3. Check balance and update the correct one based on currency
            if currency == "ALL":
                if store_all_balance < amount_paid:
                    return jsonify({"error": "Insufficient ALL_Balance"}), 400
                new_all_balance = store_all_balance - amount_paid
                cursor.execute("""
                    UPDATE stores SET ALL_Balance = %s WHERE StoreID = %s
                """, (new_all_balance, store_id))

            elif currency == "EUR":
                if store_balance < amount_paid:
                    return jsonify({"error": "Insufficient Balance"}), 400
                new_balance = store_balance - amount_paid
                cursor.execute("""
                    UPDATE stores SET Balance = %s WHERE StoreID = %s
                """, (new_balance, store_id))

            else:
                return jsonify({"error": f"Unsupported currency: {currency}"}), 400

            # 4. Update supply table
            cursor.execute("""
                UPDATE supply 
                SET AmountPaid = %s, AmountDue = %s 
                WHERE ID = %s
            """, (current_amount_paid + amount_paid, new_amount_due, supplier_id))

            # 5. Optional: mark as Paid if due is 0
            if new_amount_due == 0:
                cursor.execute("UPDATE supply SET SupplyStat = 'Paid' WHERE ID = %s", (supplier_id,))

            connection.commit()

        connection.close()
        return jsonify({"message": "Payment and store balance updated successfully"}), 200

    except Exception as e:
        print("Error in pay_supplier:", str(e))
        return jsonify({"error": str(e)}), 500
  

@app.route("/total-supply", methods=["GET"])
def get_total_supply():
    connection = get_db_connection()
    cursor = connection.cursor()  # Get results as a dictionary

    cursor.execute("SELECT COALESCE(SUM(SupplyValue), 0) AS total_supply FROM supply")
    result = cursor.fetchall()  # Fetch all rows

    cursor.close()
    connection.close()

    # Extract the total value from the first row
    total = result[0]["total_supply"] if result else 0  

    return jsonify({"total": total})

@app.route('/products', methods=['GET', 'POST'])
def get_products():
    conn = get_db_connection()
    cursor = conn.cursor()  # Ensures we get results as dictionaries
    
    cursor.execute('SELECT * FROM products')
    products = cursor.fetchall()

    cursor.close()
    conn.close()

    if not products:
        return jsonify({"error": "No products found"}), 404

    return jsonify(products), 200  # Return store data with a 200 status

@app.route('/swap_products', methods=['PATCH'])
def swap_product_store():
    data = request.json
    product1_id = data.get("product1_id")  # Selected product
    product2_id = data.get("product2_id")  # Target product from another store

    if not product1_id or not product2_id:
        return jsonify({"error": "Both product IDs are required"}), 400

    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        # Fetch current StoreIDs of both products
        cursor.execute("SELECT StoreID FROM products WHERE ID = %s", (product1_id,))
        product1_store = cursor.fetchone()

        cursor.execute("SELECT StoreID FROM products WHERE ID = %s", (product2_id,))
        product2_store = cursor.fetchone()

        if not product1_store or not product2_store:
            return jsonify({"error": "One or both products not found"}), 404

        # Swap StoreIDs
        cursor.execute("UPDATE products SET StoreID = %s WHERE ID = %s", (product2_store['StoreID'], product1_id))
        cursor.execute("UPDATE products SET StoreID = %s WHERE ID = %s", (product1_store['StoreID'], product2_id))
        conn.commit()

        return jsonify({"message": "Products swapped successfully"}), 200
    except Exception as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close()
        conn.close()


@app.route('/requests', methods=['POST'])
def create_request():
    data = request.json
    admin_id = data['admin_id']
    user_id = data['user_id']
    product1_id = data['product1_id']  # Selected product
    product2_id = data['product2_id']  # Target product from another store
    
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("""INSERT INTO Requests (AdminID, UserID, Product1ID, Product2ID, Status, RequestDate) 
                     VALUES (%s, %s, %s, %s, 'Pending', NOW())""", (admin_id, user_id, product1_id, product2_id))
    conn.commit()
    conn.close()
    return jsonify({"message": "Request created successfully"}), 201

# Fetch all requests
@app.route('/requests', methods=['GET'])
def get_requests():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM Requests")
    requests = cursor.fetchall()
    conn.close()
    return jsonify(requests)

@app.route('/requests/<int:request_id>', methods=['PUT'])
def update_request(request_id):
    data = request.json
    status = data['status']  # 'Approved' or 'Rejected'

    if status not in ['Approved', 'Rejected']:
        return jsonify({"error": "Invalid status"}), 400

    conn = get_db_connection()
    cursor = conn.cursor()

    # Update the request status
    cursor.execute("UPDATE Requests SET Status = %s, ApprovalDate = NOW() WHERE RequestID = %s", (status, request_id))

    if status == 'Approved':
        cursor.execute("SELECT Product1ID, Product2ID FROM Requests WHERE RequestID = %s", (request_id,))
        request_data = cursor.fetchone()
        if request_data:
            # Fetch current StoreIDs of both products
            cursor.execute("SELECT StoreID FROM Products WHERE ID = %s", (request_data['Product1ID'],))
            product1_store = cursor.fetchone()
            cursor.execute("SELECT StoreID FROM Products WHERE ID = %s", (request_data['Product2ID'],))
            product2_store = cursor.fetchone()

            if product1_store and product2_store:
                # Swap StoreIDs
                cursor.execute("UPDATE Products SET StoreID = %s WHERE ID = %s", (product2_store['StoreID'], request_data['Product1ID']))
                cursor.execute("UPDATE Products SET StoreID = %s WHERE ID = %s", (product1_store['StoreID'], request_data['Product2ID']))

    conn.commit()
    conn.close()

    return jsonify({"message": f"Request {status.lower()} successfully"})

@app.route('/products/names', methods=['POST'])
def get_product_names():
    data = request.json
    product_ids = data.get('productIds', [])

    if not product_ids:
        return jsonify({})

    conn = get_db_connection()
    cursor = conn.cursor()
    format_strings = ','.join(['%s'] * len(product_ids))
    cursor.execute(f"SELECT ID, Name FROM products WHERE ID IN ({format_strings})", tuple(product_ids))
    
    products = {row['ID']: row['Name'] for row in cursor.fetchall()}
    conn.close()

    return jsonify(products)

@app.route('/create_order', methods=['POST'])
def create_order():
    connection = None
    cursor = None
    try:
        data = request.json
        client_name = data.get('ClientName')
        total_value = data.get('TotalValue')
        currency = data.get('Currency')
        currency_order = data.get('Currency')
        agent_id = data.get('AgentID')
        store_id = data.get('StoreID')
        turn_id = data.get('TurnID')
        order_items = data.get('OrderItems')
        order_type = data.get('Type')
        amount_paid = data.get('AmountPaid')
        exchanged_products = data.get('ExchangedProducts', [])

        for exchanged in exchanged_products:
            currency = exchanged.get('Currency', currency)

        # Determine payment status
        if round(float(amount_paid), 2) >= round(float(total_value), 2):
            status = "Paid"
        else:
            status = "Unpaid"

        print(f"""
        🔎 DEBUG:
        client_name: {client_name}
        total_value: {total_value}
        amount_paid: {amount_paid}
        currency: {currency}
        agent_id: {agent_id}
        store_id: {store_id}
        order_items: {order_items}
        order_type: {order_type}
        exchanged_products: {exchanged_products}
        """)

        if not client_name or amount_paid is None or not currency or not agent_id or not store_id or not order_items:
            return jsonify({'message': 'Missing required fields'}), 400

        connection = get_db_connection()
        cursor = connection.cursor()
        connection.begin()

        # Insert the main order
        insert_order_query = """
        INSERT INTO orders (ClientName, TotalValue, Currency, AgentID, StoreID, TurnID, AmountPaid, Status, OrderDate)
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, NOW())
        """
        cursor.execute(insert_order_query, (
            client_name, total_value, currency, agent_id, store_id, turn_id, amount_paid, status
        ))
        order_id = cursor.lastrowid

        # Insert order items and remove them from inventory
        for item in order_items:
            insert_item_query = """
            INSERT INTO order_item (OrderID, Price, ProductName, Color, ProductSpec)
            VALUES (%s, %s, %s, %s, %s)
            """
            cursor.execute(insert_item_query, (
                order_id, item['Price'], item['ProductName'], item['Color'], item['Storage']
            ))

            delete_product_query = "DELETE FROM products WHERE ID = %s"
            cursor.execute(delete_product_query, (item['ProductID'],))

        # Handle exchanged products (if type is 'Exchange')
        if order_type and order_type.lower() == 'exchange' and exchanged_products:
            total_exchange_value = sum(p['Price'] * p.get('Quantity', 1) for p in exchanged_products)

            insert_supply_query = """
            INSERT INTO supply (SupplierName, SupplyValue, SupplyCurrency, StoreID, Date, AmountDue, AmountPaid, SupplyStat, TurnID, Type)
            VALUES (%s, %s, %s, %s, NOW(), %s, %s, %s, %s, %s)
            """
            cursor.execute(insert_supply_query, (
                client_name,
                total_exchange_value,
                currency,
                store_id,
                0,
                total_exchange_value,
                "Paid",
                turn_id,
                'Exchange'
            ))
            supply_id = cursor.lastrowid

            # Add exchanged products back into inventory
            for exchanged in exchanged_products:
                name = exchanged['ProductName']
                price = exchanged['Price']
                color = exchanged.get('Color', '')
                storage = exchanged.get('Storage', '')
                sale_price = exchanged.get('SalePrice', 0)
                quantity = exchanged.get('Quantity', 1)
                currency = exchanged.get('Currency', '')

                for _ in range(quantity):
                    insert_supply_product_query = """
                    INSERT INTO supply_products (Name, Price, Currency, Color, Storage, StoreID, SupplierID)
                    VALUES (%s, %s, %s, %s, %s, %s, %s)
                    """
                    cursor.execute(insert_supply_product_query, (
                        name, price, currency, color, storage, store_id, supply_id
                    ))

                    insert_product_query = """
                    INSERT INTO products (Name, Price, Currency, Color, Storage, SalePrice, StoreID, SupplierID)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                    """
                    cursor.execute(insert_product_query, (
                        name, price, currency, color, storage, sale_price, store_id, supply_id
                    ))

            # ✅ Update balance correctly: subtract exchanged value and add payment
            if currency.upper() == "EUR":
                update_balance_query_turn = """
                UPDATE sales_turns
                SET Balance = Balance - %s + %s
                WHERE TurnID = %s
                """
            elif currency.upper() == "ALL":
                update_balance_query_turn = """
                UPDATE sales_turns
                SET ALL_Balance = ALL_Balance - %s + %s
                WHERE TurnID = %s
                """
            else:
                return jsonify({'message': 'Unsupported currency'}), 400

            cursor.execute(update_balance_query_turn, (total_exchange_value, amount_paid, turn_id))

        else:
            # Normal order: just add payment
            if currency.upper() == "EUR":
                update_balance_query = """
                UPDATE sales_turns
                SET Balance = Balance + %s
                WHERE TurnID = %s
                """
            elif currency.upper() == "ALL":
                update_balance_query = """
                UPDATE sales_turns
                SET ALL_Balance = ALL_Balance + %s
                WHERE TurnID = %s
                """
            else:
                return jsonify({'message': 'Unsupported currency'}), 400

            cursor.execute(update_balance_query, (amount_paid, turn_id))

        connection.commit()
        return jsonify({'message': 'Order created successfully!'}), 201

    except pymysql.MySQLError as db_error:
        print(f"MySQL error: {db_error}")
        if connection:
            connection.rollback()
        return jsonify({'message': f'MySQL error: {str(db_error)}'}), 500

    except Exception as e:
        print(f"General error: {e}")
        if connection:
            connection.rollback()
        return jsonify({'message': f'Error creating order: {str(e)}'}), 500

    finally:
        if cursor is not None:
            cursor.close()
        if connection is not None:
            connection.close()




@app.route('/orders', methods=['GET'])
def get_orders():
    cursor = None
    connection = None
    try:
        # Connect to the database
        connection = get_db_connection()
        cursor = connection.cursor()

        # Fetch all orders from the database
        fetch_orders_query = """
        SELECT o.ID, o.ClientName, o.TotalValue, o.Currency, o.AgentID, o.StoreID, o.AmountPaid, o.Status, o.OrderDate
        FROM orders o
        """
        cursor.execute(fetch_orders_query)

        # Fetch all the results
        orders = cursor.fetchall()

        # If no orders are found
        if not orders:
            return jsonify({'message': 'No orders found'}), 404

        # Return the orders in JSON format
        return jsonify({'orders': orders}), 200

    except pymysql.MySQLError as db_error:
        # Handle MySQL-specific errors
        print(f"MySQL error: {db_error}")
        return jsonify({'message': f'MySQL error: {str(db_error)}'}), 500

    except Exception as e:
        # Handle other general errors
        print(f"General error: {e}")
        return jsonify({'message': f'Error fetching orders: {str(e)}'}), 500

    finally:
        # Ensure the database connection is closed
        if cursor:
            cursor.close()
        if connection:
            connection.close()

@app.route('/close-turn', methods=['POST'])
def close_turn():
    print("✅ /close-turn was hit!")

    try:
        data = request.get_json()
        print("🔍 Raw request data:", data)

        if not data or "userId" not in data:
            print("❌ Missing userId in request body")
            return jsonify({"error": "Missing userId"}), 400

        user_id = data.get("userId")
        print("👤 userId received:", user_id)

        conn = get_db_connection()
        with conn.cursor() as cursor:
            cursor.execute("""
                SELECT TurnID, Balance, ALL_Balance, StoreID FROM sales_turns 
                WHERE UserID = %s AND Status = 'Open'
            """, (user_id,))
            turn = cursor.fetchone()
            print("📦 Query result for open turn:", turn)

            if not turn:
                print("❌ No open turn found for user:", user_id)
                return jsonify({"error": "No open turn found"}), 404

            turn_id = turn["TurnID"]
            turn_balance = turn["Balance"]
            ALL_Balance = turn["ALL_Balance"]
            store_id = turn["StoreID"]

            print(f"✅ Found open turn: TurnID={turn_id}, Balance={turn_balance}, StoreID={store_id}")

            cursor.execute("""
                UPDATE sales_turns 
                SET Status = 'Closed', ClosedAt = NOW() 
                WHERE TurnID = %s
            """, (turn_id,))

            cursor.execute("""
                UPDATE stores 
                SET Balance = Balance + %s 
                WHERE StoreID = %s
            """, (turn_balance, store_id))

            cursor.execute("""
                UPDATE stores 
                SET ALL_Balance = ALL_Balance + %s 
                WHERE StoreID = %s
            """, (ALL_Balance, store_id))

            conn.commit()

        conn.close()
        print("✅ Turn closed successfully")
        return jsonify({"message": "Turn closed successfully"}), 200

    except Exception as e:
        print("❌ Exception occurred during close-turn:")
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500

    
@app.route('/current-turn', methods=['GET'])
def get_current_turn():
    user_id = request.args.get("userId")

    if not user_id:
        return jsonify({"error": "Missing userId parameter"}), 400

    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        cursor.execute("""
            SELECT * FROM sales_turns 
            WHERE UserID = %s AND ClosedAt IS NULL
            ORDER BY OpenedAt DESC 
            LIMIT 1
        """, (user_id,))
        
        turn = cursor.fetchone()
        if turn:
            return jsonify({"turn": dict(turn)})
        else:
            return jsonify({"turn": None})
    except Exception as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close()
        conn.close()

@app.route('/all-turns', methods=['GET'])
def get_all_turns():
    user_id = request.args.get("userId")
    if not user_id:
        return jsonify({"error": "Missing userId"}), 400

    conn = get_db_connection()
    cursor = conn.cursor()
    try:
        cursor.execute("""
            SELECT * FROM sales_turns
            WHERE UserID = %s
            ORDER BY OpenedAt DESC
        """, (user_id,))
        turns = cursor.fetchall()
        return jsonify({"turns": [dict(row) for row in turns]})
    except Exception as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close()
        conn.close()

@app.route('/turn-details-sales', methods=['GET'])
def get_turn_details():
    turn_id = request.args.get('turnId')
    if not turn_id:
        return jsonify({"error": "Missing turnId parameter"}), 400

    conn = get_db_connection()
    try:
        with conn.cursor() as cursor:
            # Get all sales (orders) for the given TurnID
            cursor.execute("""
                SELECT * FROM orders
                WHERE TurnID = %s
            """, (turn_id,))
            sales = cursor.fetchall()

            # Get order IDs
            order_ids = [order['ID'] for order in sales]

            # Default: no products
            products_by_order = {}

            if order_ids:
                # Prepare placeholders for the IN clause
                placeholders = ','.join(['%s'] * len(order_ids))

                # Query order items for all orders at once
                cursor.execute(f"""
                    SELECT OrderID, ProductName FROM order_item
                    WHERE OrderID IN ({placeholders})
                """, tuple(order_ids))

                all_products = cursor.fetchall()

                # Group products by OrderID
                for product in all_products:
                    product_name = product['ProductName']
                    if product_name:
                        products_by_order.setdefault(product['OrderID'], []).append(product_name)

            # Add 'Products' to each order
            print(products_by_order)
            for order in sales:
                order['Products'] = products_by_order.get(order['ID'], [])

        return jsonify(sales)
    finally:
        conn.close()

@app.route('/turn-details', methods=['GET'])
def get_turn_details_supplies():
    turn_id = request.args.get('turnId')
    if not turn_id:
        return jsonify({"error": "Missing turnId parameter"}), 400

    conn = get_db_connection()
    try:
        with conn.cursor() as cursor:
            # Get all supplies for the given TurnID
            cursor.execute("""
                SELECT * FROM supply
                WHERE TurnID = %s
            """, (turn_id,))
            supplies = cursor.fetchall()

            # Get supplier IDs from the supplies
            supplier_ids = [supply['ID'] for supply in supplies]

            products_by_supplier = {}

            if supplier_ids:
                placeholders = ','.join(['%s'] * len(supplier_ids))

                # Get all supply products by SupplierID
                cursor.execute(f"""
                    SELECT SupplierID, Name FROM supply_products
                    WHERE SupplierID IN ({placeholders})
                """, tuple(supplier_ids))

                all_supply_products = cursor.fetchall()

                # Group product names by SupplierID
                for prod in all_supply_products:
                    product_name = prod['Name']
                    if product_name:
                        products_by_supplier.setdefault(prod['SupplierID'], []).append(product_name)

            # Add 'Products' to each supply entry
            for supply in supplies:
                supply['Products'] = products_by_supplier.get(supply['ID'], [])

        return jsonify(supplies)
    finally:
        conn.close()

@app.route('/export-supply-excel', methods=['GET'])
def export_paid_supplies_with_products():
    conn = get_db_connection()
    cursor = conn.cursor()

    cursor.execute("""
        SELECT 
            s.ID AS SupplyID,
            s.SupplierName,
            s.Date,
            s.SupplyCurrency,
            s.SupplyValue,
            p.Name AS ProductName,
            p.Price,
            p.Currency AS ProductCurrency,
            p.Color,
            p.Storage
        FROM supply s
        JOIN supply_products p ON s.ID = p.SupplierID
        WHERE s.SupplyStat = 'paid'
        ORDER BY s.ID
    """)

    rows = cursor.fetchall()
    columns = [desc[0] for desc in cursor.description]
    df = pd.DataFrame(rows, columns=columns)

    # Calculate separate totals
    unique_supplies = df.drop_duplicates(subset=["SupplyID", "SupplyCurrency", "SupplyValue"])
    totals = unique_supplies.groupby("SupplyCurrency")["SupplyValue"].sum()

    total_all = totals.get("ALL", 0)
    total_eur = totals.get("EUR", 0)


    # Create total rows for each currency
    total_rows = pd.DataFrame([
        {'SupplierName': 'TOTAL ALL', 'SupplyValue': total_all},
        {'SupplierName': 'TOTAL EUR', 'SupplyValue': total_eur}
    ])

    df_total = pd.concat([df, total_rows], ignore_index=True)

    # Create Excel file
    output = io.BytesIO()
    with pd.ExcelWriter(output, engine='openpyxl') as writer:
        df_total.to_excel(writer, index=False, sheet_name="Paid Supplies")
        workbook = writer.book
        worksheet = writer.sheets["Paid Supplies"]

        # Define styles
        header_font = Font(bold=True, color="FFFFFF")
        header_fill = PatternFill("solid", fgColor="4F81BD")
        total_fill = PatternFill("solid", fgColor="D9E1F2")
        zebra_fill = PatternFill("solid", fgColor="F2F2F2")
        center_alignment = Alignment(horizontal="center", vertical="center")
        border = Border(left=Side(style='thin'),
                        right=Side(style='thin'),
                        top=Side(style='thin'),
                        bottom=Side(style='thin'))

        # Style header
        for col_num, column_title in enumerate(df_total.columns, 1):
            cell = worksheet.cell(row=1, column=col_num)
            cell.font = header_font
            cell.fill = header_fill
            cell.alignment = center_alignment
            cell.border = border

        # Style rows
        for row in range(2, worksheet.max_row + 1):
            for col in range(1, worksheet.max_column + 1):
                cell = worksheet.cell(row=row, column=col)
                cell.border = border
                if row % 2 == 0:
                    cell.fill = zebra_fill
                # Highlight total rows
                if worksheet.cell(row=row, column=2).value in ["TOTAL ALL", "TOTAL EUR"]:
                    cell.fill = total_fill
                    cell.font = Font(bold=True)

        # Auto-adjust column widths
        for col in worksheet.columns:
            max_length = max(len(str(cell.value)) if cell.value else 0 for cell in col)
            adjusted_width = max_length + 2
            worksheet.column_dimensions[get_column_letter(col[0].column)].width = adjusted_width

    output.seek(0)
    return send_file(output, download_name="paid_supplies_styled.xlsx", as_attachment=True)

@app.route('/export-unpaid-supply-excel', methods=['GET'])
def export_unpaid_supplies_with_products():
    conn = get_db_connection()
    cursor = conn.cursor()

    cursor.execute("""
        SELECT 
            s.ID AS SupplyID,
            s.SupplierName,
            s.Date,
            s.SupplyCurrency,
            s.SupplyValue,
            p.Name AS ProductName,
            p.Price,
            p.Currency AS ProductCurrency,
            p.Color,
            p.Storage
        FROM supply s
        JOIN supply_products p ON s.ID = p.SupplierID
        WHERE s.SupplyStat = 'unpaid'
        ORDER BY s.ID
    """)

    rows = cursor.fetchall()
    columns = [desc[0] for desc in cursor.description]
    df = pd.DataFrame(rows, columns=columns)

    # Totals
    unique_supplies = df.drop_duplicates(subset=["SupplyID", "SupplyCurrency", "SupplyValue"])
    totals = unique_supplies.groupby("SupplyCurrency")["SupplyValue"].sum()

    total_all = totals.get("ALL", 0)
    total_eur = totals.get("EUR", 0)

    total_rows = pd.DataFrame([
        {'SupplierName': 'TOTAL ALL', 'SupplyValue': total_all},
        {'SupplierName': 'TOTAL EUR', 'SupplyValue': total_eur}
    ])
    df_total = pd.concat([df, total_rows], ignore_index=True)

    # Save to Excel with styling
    output = io.BytesIO()
    with pd.ExcelWriter(output, engine="openpyxl") as writer:
        df_total.to_excel(writer, index=False, sheet_name="UnpaidSupplies")
        workbook = writer.book
        worksheet = writer.sheets["UnpaidSupplies"]

        # Red header style
        header_fill = PatternFill(start_color="FF0000", end_color="FF0000", fill_type="solid")
        header_font = Font(color="FFFFFF", bold=True)
        for cell in worksheet[1]:
            cell.fill = header_fill
            cell.font = header_font
            cell.alignment = Alignment(horizontal="center", vertical="center")

        # Auto column width
        for col in worksheet.columns:
            max_length = 0
            col_name = col[0].column_letter
            for cell in col:
                try:
                    if cell.value:
                        max_length = max(max_length, len(str(cell.value)))
                except:
                    pass
            worksheet.column_dimensions[col_name].width = max_length + 2

        # Style totals rows (last 2 rows in red)
        last_row = worksheet.max_row
        for r in range(last_row - 1, last_row + 1):
            for cell in worksheet[r]:
                cell.fill = PatternFill(start_color="FFC7CE", end_color="FFC7CE", fill_type="solid")
                cell.font = Font(color="9C0006", bold=True)

    output.seek(0)

    return send_file(
        output,
        download_name="unpaid_supplies.xlsx",
        as_attachment=True,
        mimetype="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    )

@app.route('/export-stock-excel', methods=['GET'])
def export_stock_excel():
    conn = get_db_connection()
    cursor = conn.cursor()

    cursor.execute("""
        SELECT 
            p.ID,
            p.Name,
            p.Price,
            p.Currency,
            p.Color,
            p.Storage,
            s.StoreName,
            sp.SupplierName
        FROM products p
        LEFT JOIN stores s ON p.StoreID = s.StoreID
        LEFT JOIN supply sp ON p.SupplierID = sp.ID
        ORDER BY p.ID
    """)

    rows = cursor.fetchall()
    columns = [desc[0] for desc in cursor.description]
    df = pd.DataFrame(rows, columns=columns)

    # Optional: add total number of products
    total_row = pd.DataFrame([{
        "Name": "TOTAL PRODUCTS",
        "ID": len(df)
    }])
    df_total = pd.concat([df, total_row], ignore_index=True)

    output = io.BytesIO()
    with pd.ExcelWriter(output, engine='openpyxl') as writer:
        df_total.to_excel(writer, index=False, sheet_name="Stock")

        # Styling
        from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
        from openpyxl.utils import get_column_letter

        ws = writer.sheets["Stock"]

        header_font = Font(bold=True, color="FFFFFF")
        header_fill = PatternFill("solid", fgColor="4F81BD")
        zebra_fill = PatternFill("solid", fgColor="F9F9F9")
        total_fill = PatternFill("solid", fgColor="DDEBF7")
        border = Border(left=Side(style='thin'),
                        right=Side(style='thin'),
                        top=Side(style='thin'),
                        bottom=Side(style='thin'))

        for col_num, col_name in enumerate(df_total.columns, 1):
            cell = ws.cell(row=1, column=col_num)
            cell.font = header_font
            cell.fill = header_fill
            cell.alignment = Alignment(horizontal="center")
            cell.border = border

        for row in range(2, ws.max_row + 1):
            for col in range(1, ws.max_column + 1):
                cell = ws.cell(row=row, column=col)
                cell.border = border
                if row % 2 == 0:
                    cell.fill = zebra_fill
                if row == ws.max_row:
                    cell.fill = total_fill
                    cell.font = Font(bold=True)

        for col in ws.columns:
            max_len = max(len(str(cell.value or "")) for cell in col)
            ws.column_dimensions[get_column_letter(col[0].column)].width = max_len + 2

    output.seek(0)
    return send_file(output, download_name="stock.xlsx", as_attachment=True)

@app.route('/order/<int:order_id>', methods=['GET'])
def get_single_order(order_id):
    try:
        connection = get_db_connection()
        cursor = connection.cursor(pymysql.cursors.DictCursor)
        cursor.execute("SELECT * FROM orders WHERE ID = %s", (order_id,))
        order = cursor.fetchone()
        if not order:
            return jsonify({'message': 'Order not found'}), 404
        return jsonify(order), 200
    except Exception as e:
        return jsonify({'message': f'Error: {str(e)}'}), 500
    finally:
        cursor.close()
        connection.close()

@app.route('/pay-order', methods=['POST'])
def pay_order():
    data = request.json
    order_id = data.get('order_id')
    amount = float(data.get('amount', 0))

    if not order_id or amount <= 0:
        return jsonify({'message': 'Invalid data'}), 400

    try:
        connection = get_db_connection()
        cursor = connection.cursor()

        # Get current paid amount and currency + TurnID
        cursor.execute("SELECT * FROM orders WHERE ID = %s", (order_id,))
        order = cursor.fetchone()
        if not order:
            return jsonify({'message': 'Order not found'}), 404
        
        print("🧾 Incoming order:", order)


        paid = float(order["AmountPaid"])
        total = float(order["TotalValue"])
        currency = order["Currency"]
        turn_id = order["TurnID"]

        new_paid = paid + amount
        status = "Paid" if new_paid >= total else "Unpaid"

        # Update order payment
        cursor.execute("""
            UPDATE orders
            SET AmountPaid = %s, Status = %s
            WHERE ID = %s
        """, (new_paid, status, order_id))

        # Update balance in sales_turns
        if currency.upper() == "EUR":
            cursor.execute("UPDATE sales_turns SET Balance = Balance + %s WHERE TurnID = %s", (amount, turn_id))
        elif currency.upper() == "ALL":
            cursor.execute("UPDATE sales_turns SET ALL_Balance = ALL_Balance + %s WHERE TurnID = %s", (amount, turn_id))
        else:
            return jsonify({'message': 'Unsupported currency'}), 400

        connection.commit()
        return jsonify({'message': 'Payment successful'}), 200

    except Exception as e:
        print("🔥 Error:", e)
        traceback.print_exc()
        return jsonify({'error': str(e)}), 500

    finally:
        cursor.close()
        connection.close()

@app.route('/accesories-supply', methods=['POST'])
def add_Acc_supply():
    data = request.json
    supplier_name = data['supplierName']
    supply_value = data['supplyValue']
    supply_currency = data['supplyCurrency']
    store_id = data['storeSupplied']
    date = data['date']
    products = data['products']

    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        # Insert supply record
        cursor.execute("INSERT INTO supply (SupplierName, SupplyValue, SupplyCurrency, StoreID, DATE, AmountDue, AmountPaid, SupplyStat) VALUES (%s, %s, %s, %s, NOW(), %s, %s, %s)",
                       (supplier_name, supply_value, supply_currency, store_id, supply_value, 0, "unpaid"))
        supply_id = cursor.lastrowid  # Get newly inserted supply ID

        # Insert products linked to the supply
        for product in products:
            cursor.execute("INSERT INTO products (Name, Price, Currency, Color, Storage, StoreID, SupplierID, SalePrice) VALUES (%s, %s, %s, %s, %s, %s, %s, %s)",
                           (product['name'], product['price'], product['Currency'],  product['color'], product['storage'], store_id, supply_id, product['salePrice']))
        for product in products:
                    cursor.execute("INSERT INTO supply_products (Name, Price, Currency, Color, Storage, StoreID, SupplierID) VALUES (%s, %s, %s, %s, %s, %s, %s)",
                                (product['name'], product['price'], product['Currency'],  product['color'], product['storage'], store_id, supply_id))

        conn.commit()
        return jsonify({"message": "Supply and products added successfully"}), 201

    except Exception as e:
        conn.rollback()
        traceback.print_exc()  # This will print the full error trace to the console
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close()
        conn.close()  

@app.route('/download/<report_type>/<int:store_id>', methods=['GET'])
def download_excel(report_type, store_id):
    try:
        conn = get_db_connection()
        with conn.cursor() as cursor:
            if report_type == 'paid_orders':
                sql = """
                    SELECT ID, ClientName, AmountPaid, Currency
                    FROM orders
                    WHERE StoreID = %s AND Status = 'paid'
                    ORDER BY ID
                """
                filename = f"paid_orders_store_{store_id}.xlsx"
                amount_column = 'AmountPaid'
                currency_column = 'Currency'
                label_column = 'Balanca'  # Where to put TOTAL ALL/EUR label

            elif report_type == 'paid_supplies':
                sql = """
                    SELECT ID AS SupplyID, SupplierName, Date, SupplyCurrency AS Currency, SupplyValue AS AmountPaid
                    FROM supply
                    WHERE StoreID = %s AND SupplyStat = 'Paid'
                    ORDER BY ID
                """
                filename = f"paid_supplies_store_{store_id}.xlsx"
                amount_column = 'AmountPaid'
                currency_column = 'Currency'
                label_column = 'SupplierName'

            elif report_type == 'balance':
                # Total of all paid orders (any currency)
                cursor.execute(
                    "SELECT SUM(AmountPaid) as total_orders_all FROM orders WHERE StoreID = %s AND Status = 'Paid' AND Currency = 'ALL'",
                    (store_id,)
                )
                total_orders_all = cursor.fetchone()['total_orders_all'] or 0

                # Total of paid supplies (any currency)
                cursor.execute(
                    "SELECT SUM(AmountPaid) as total_supplies_all FROM supply WHERE StoreID = %s AND SupplyStat = 'Paid' AND SupplyCurrency = 'ALL'",
                    (store_id,)
                )
                total_supplies_all = cursor.fetchone()['total_supplies_all'] or 0

                # Total EUR orders
                cursor.execute(
                    "SELECT SUM(AmountPaid) as total_orders_eur FROM orders WHERE StoreID = %s AND Status = 'Paid' AND Currency = 'EUR'",
                    (store_id,)
                )
                total_orders_eur = cursor.fetchone()['total_orders_eur'] or 0

                # Total EUR supplies
                cursor.execute(
                    "SELECT SUM(AmountPaid) as total_supplies_eur FROM supply WHERE StoreID = %s AND SupplyStat = 'Paid' AND SupplyCurrency = 'EUR'",
                    (store_id,)
                )
                total_supplies_eur = cursor.fetchone()['total_supplies_eur'] or 0

                # Balances
                balance_all = total_orders_all - total_supplies_all
                balance_eur = total_orders_eur - total_supplies_eur

                # Prepare data for Excel
                data = [{
                    "StoreID": store_id,
                    "TotalPaidOrders (ALL)": total_orders_all,
                    "TotalPaidSupplies (ALL)": total_supplies_all,
                    "Balance (ALL)": balance_all,
                    "TotalPaidOrders (EUR)": total_orders_eur,
                    "TotalPaidSupplies (EUR)": total_supplies_eur,
                    "Balance (EUR)": balance_eur
                }]

                filename = f"balance_store_{store_id}.xlsx"
                amount_column = None  # no column-wise totals
                label_column = 'Balance (ALL)'  # will be ignored in balance type but needed for structure

            else:
                return jsonify({"error": "Invalid report type"}), 400

            if report_type != 'balance':
                cursor.execute(sql, (store_id,))
                data = cursor.fetchall()

        df = pd.DataFrame(data)

        if amount_column and amount_column in df.columns and len(df) > 1:
            # Two separate totals if currency exists
            if currency_column and currency_column in df.columns:
                total_all = df.loc[df[currency_column] == 'ALL', amount_column].sum()
                total_eur = df.loc[df[currency_column] == 'EUR', amount_column].sum()

                # Create two total rows with labels
                total_rows = pd.DataFrame([
                    {col: "" for col in df.columns},
                    {col: "" for col in df.columns},
                ])

                total_rows.at[0, label_column] = "TOTAL ALL"
                total_rows.at[0, amount_column] = total_all
                total_rows.at[1, label_column] = "TOTAL EUR"
                total_rows.at[1, amount_column] = total_eur

                # Append total rows
                df = pd.concat([df, total_rows], ignore_index=True)

            else:
                # Single total row if no currency column
                totals = {col: "" for col in df.columns}
                totals[amount_column] = df[amount_column].sum()
                df = pd.concat([df, pd.DataFrame([totals])], ignore_index=True)

        output = io.BytesIO()
        with pd.ExcelWriter(output, engine='openpyxl') as writer:
            df.to_excel(writer, index=False, sheet_name='Report')
            workbook = writer.book
            worksheet = writer.sheets['Report']

            header_font = Font(bold=True, color="FFFFFF")
            header_fill = PatternFill("solid", fgColor="4F81BD")
            total_fill = PatternFill("solid", fgColor="D9E1F2")
            zebra_fill = PatternFill("solid", fgColor="F2F2F2")
            center_alignment = Alignment(horizontal="center", vertical="center")
            border = Border(left=Side(style='thin'),
                            right=Side(style='thin'),
                            top=Side(style='thin'),
                            bottom=Side(style='thin'))

            # Style header
            for col_num, column_title in enumerate(df.columns, 1):
                cell = worksheet.cell(row=1, column=col_num)
                cell.font = header_font
                cell.fill = header_fill
                cell.alignment = center_alignment
                cell.border = border

            # Style data and totals rows
            for row in range(2, worksheet.max_row + 1):
                is_total_row = False
                # Check if label column contains TOTAL ALL or TOTAL EUR
                label_val = worksheet.cell(row=row, column=df.columns.get_loc(label_column) + 1).value if label_column else None
                if label_val in ("TOTAL ALL", "TOTAL EUR"):
                    is_total_row = True

                for col in range(1, worksheet.max_column + 1):
                    cell = worksheet.cell(row=row, column=col)
                    cell.border = border
                    if row % 2 == 0 and not is_total_row:
                        cell.fill = zebra_fill
                    if is_total_row:
                        cell.fill = total_fill
                        cell.font = Font(bold=True)

            # Auto-adjust column widths
            for col in worksheet.columns:
                max_length = max(len(str(cell.value)) if cell.value else 0 for cell in col)
                adjusted_width = max_length + 2
                worksheet.column_dimensions[get_column_letter(col[0].column)].width = adjusted_width

        output.seek(0)

        return send_file(
            output,
            mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            as_attachment=True,
            download_name=filename
        )

    except Exception as e:
        print("Error:", e)
        return jsonify({"error": "Server error"}), 500

    finally:
        if conn:
            conn.close()


@app.route("/sales_turns/daily")
def sales_turns_daily():
    conn = get_db_connection()
    with conn.cursor() as cursor:
        cursor.execute("""
            SELECT DATE(OpenedAt) as day,
                   SUM(Balance) as total_eur,
                   SUM(ALL_Balance) as total_all
            FROM sales_turns
            GROUP BY DATE(OpenedAt)
            ORDER BY day
        """)
        result = cursor.fetchall()

    conn.close()

    # Convert Decimal/None to float for JSON
    formatted = []
    for row in result:
        formatted.append({
            "day": str(row["day"]),  # keep date as string
            "total_eur": float(row["total_eur"]) if row["total_eur"] is not None else None,
            "total_all": float(row["total_all"]) if row["total_all"] is not None else None
        })

    return jsonify(formatted)


@app.route("/sales_turns/weekly")
def sales_turns_weekly():
    conn = get_db_connection()
    with conn.cursor() as cursor:
        cursor.execute("""
            SELECT YEARWEEK(OpenedAt, 1) as week,
                   SUM(Balance) as total_eur,
                   SUM(ALL_Balance) as total_all
            FROM sales_turns
            GROUP BY YEARWEEK(OpenedAt, 1)
            ORDER BY week
        """)
        result = cursor.fetchall()

    conn.close()

    # Convert Decimal/None to float for JSON
    formatted = []
    for row in result:
        formatted.append({
            "week": int(row["week"]),
            "total_eur": float(row["total_eur"]) if row["total_eur"] is not None else None,
            "total_all": float(row["total_all"]) if row["total_all"] is not None else None
        })

    return jsonify(formatted)


# ---- SEARCH PRODUCTS ----
@app.route("/products/search", methods=["GET"])
def search_products():
    query = request.args.get("q", "")
    conn = get_db_connection()
    with conn.cursor() as cursor:
        sql = """
        SELECT p.ID, p.Name, p.Price, p.Currency, p.Color, p.Storage, 
               p.SalePrice, 
               s.StoreName, sup.SupplierName
        FROM products p
        JOIN stores s ON p.StoreID = s.StoreID
        JOIN supply sup ON p.SupplierID = sup.ID
        WHERE p.Name LIKE %s OR p.ID LIKE %s
        """
        cursor.execute(sql, (f"%{query}%", f"%{query}%"))
        result = cursor.fetchall()
    conn.close()
    return jsonify(result)

# ---- UPDATE PRODUCT ----
@app.route("/products/update/<int:product_id>", methods=["PUT"])
def update_product(product_id):
    data = request.json
    conn = get_db_connection()
    with conn.cursor() as cursor:
        sql = """
        UPDATE products
        SET Name=%s, Price=%s, Currency=%s, Color=%s, Storage=%s, SalePrice=%s
        WHERE ID=%s
        """
        cursor.execute(sql, (
            data["Name"], data["Price"], data["Currency"],
            data["Color"], data["Storage"], data["SalePrice"], product_id
        ))
        conn.commit()
    conn.close()
    return jsonify({"message": "Product updated successfully!"})


#phone models section
@app.route('/api/phone-models', methods=['GET'])
def get_phone_models():
    conn = get_db_connection()
    try:
        with conn.cursor() as cursor:
            cursor.execute("SELECT * FROM phone_models")
            models = cursor.fetchall()
        return jsonify(models), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/phone-models', methods=['POST'])
def add_phone_model():
    data = request.get_json()
    brand = data.get('brand')
    model_name = data.get('model_name')
    conn = get_db_connection()

    try:
        with conn.cursor() as cursor:
            cursor.execute(
                "INSERT INTO phone_models (brand, model_name) VALUES (%s, %s)",
                (brand, model_name)
            )
            conn.commit()
        return jsonify({'message': 'Model added'}), 201
    except pymysql.err.IntegrityError:
        return jsonify({'error': 'Model already exists'}), 409
    except Exception as e:
        return jsonify({'error': str(e)}), 500


if __name__ == "__main__":
    app.run(debug=True, port=5000)
