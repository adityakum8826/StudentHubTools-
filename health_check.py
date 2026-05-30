import os
import re
import py_compile
import importlib.util


class Color:
    RED = '\033[91m'
    GREEN = '\033[92m'
    YELLOW = '\033[93m'
    BLUE = '\033[94m'
    RESET = '\033[0m'


def print_header(title):
    print(f"\n{Color.BLUE}========================================{Color.RESET}")
    print(f"{Color.BLUE} {title} {Color.RESET}")
    print(f"{Color.BLUE}========================================{Color.RESET}")


def check_python_syntax():
    print_header("1. Checking Python Syntax")
    py_files = [f for f in os.listdir('.') if f.endswith('.py') and f != 'health_check.py']
    if os.path.exists('api'):
        py_files.extend([f"api/{f}" for f in os.listdir('api') if f.endswith('.py')])

    errors = 0
    for file in py_files:
        try:
            py_compile.compile(file, doraise=True)
            print(f"[{Color.GREEN}OK{Color.RESET}] {file}")
        except py_compile.PyCompileError as e:
            print(f"[{Color.RED}ERROR{Color.RESET}] {file}:\n   {e.msg}")
            errors += 1
    return errors


def check_html_includes():
    print_header("2. Checking HTML Includes")
    index_path = os.path.join('templates', 'index.html')
    if not os.path.exists(index_path):
        print(f"[{Color.RED}ERROR{Color.RESET}] templates/index.html is missing!")
        return 1

    errors = 0
    with open(index_path, 'r', encoding='utf-8') as f:
        content = f.read()

    includes = re.findall(r"{%\s*include\s*'([^']+)'\s*%}", content)
    for include in includes:
        file_path = os.path.join('templates', include)
        if os.path.exists(file_path):
            print(f"[{Color.GREEN}OK{Color.RESET}] Found {include}")
        else:
            print(f"[{Color.RED}MISSING{Color.RESET}] {include} is referenced in index.html but does not exist!")
            errors += 1
    return errors


def check_js_html_bindings():
    print_header("3. Checking JavaScript to HTML Bindings (IDs)")
    js_path = os.path.join('static', 'js', 'main.js')
    if not os.path.exists(js_path):
        print(f"[{Color.RED}ERROR{Color.RESET}] static/js/main.js is missing!")
        return 1

    with open(js_path, 'r', encoding='utf-8') as f:
        js_content = f.read()
    js_ids = set(re.findall(r"getElementById\(['\"]([^'\"]+)['\"]\)", js_content))

    html_ids = set()
    html_dir = 'templates'
    for root, _, files in os.walk(html_dir):
        for file in files:
            if file.endswith('.html'):
                with open(os.path.join(root, file), 'r', encoding='utf-8') as f:
                    content = f.read()
                    found_ids = re.findall(r'id=["\']([^"\']+)["\']', content)
                    html_ids.update(found_ids)

    errors = 0
    for js_id in js_ids:
        if js_id not in html_ids:
            print(f"[{Color.YELLOW}WARNING{Color.RESET}] JS looks for id='{js_id}', but it is missing in your HTML!")
            errors += 1

    if errors == 0:
        print(f"[{Color.GREEN}OK{Color.RESET}] All {len(js_ids)} DOM element IDs match perfectly.")
    return errors


def check_local_storage_volatility():
    print_header("4. Checking Local Storage Data Safety")
    app_path = 'app.py'
    if not os.path.exists(app_path):
        print(f"[{Color.RED}ERROR{Color.RESET}] app.py is missing!")
        return 1

    errors = 0
    with open(app_path, 'r', encoding='utf-8') as f:
        content = f.read()

    # Check if a fixed port is assigned to prevent LocalStorage wiping
    if 'http_port=' not in content:
        print(
            f"[{Color.RED}DATA RISK{Color.RESET}] Your pywebview does not have a fixed 'http_port'. LocalStorage will wipe on every restart!")
        errors += 1
    else:
        print(f"[{Color.GREEN}OK{Color.RESET}] Fixed HTTP port is configured. LocalStorage is bound safely.")

    # Check if a persistent user data path is assigned
    if 'user_data_path=' not in content:
        print(
            f"[{Color.RED}DATA RISK{Color.RESET}] Your pywebview does not have a 'user_data_path'. System may clear cache unexpectedly!")
        errors += 1
    else:
        print(f"[{Color.GREEN}OK{Color.RESET}] Persistent user_data_path is configured.")

    return errors


def check_dependencies():
    print_header("5. Checking Installed Packages (requirements.txt)")
    req_path = 'requirements.txt'
    if not os.path.exists(req_path):
        print(f"[{Color.YELLOW}WARNING{Color.RESET}] requirements.txt is missing!")
        return 0

    errors = 0
    with open(req_path, 'r') as f:
        lines = f.readlines()

    for line in lines:
        package = line.split('>=')[0].split('==')[0].strip()
        if not package: continue

        # Mapping PyPI names to import names
        import_name = package.replace('-', '_')
        if package.lower() == 'pillow':
            import_name = 'PIL'
        elif package.lower() == 'python-docx':
            import_name = 'docx'
        elif package.lower() == 'pywin32':
            import_name = 'win32com'
        elif package.lower() == 'flask-sqlalchemy':
            import_name = 'flask_sqlalchemy'
        elif package.lower() == 'python-dotenv':
            import_name = 'dotenv'

        if importlib.util.find_spec(import_name) is None:
            print(f"[{Color.RED}MISSING{Color.RESET}] Library '{package}' is not installed! Run: pip install {package}")
            errors += 1
        else:
            print(f"[{Color.GREEN}OK{Color.RESET}] {package} is installed.")

    return errors


def run_diagnostics():
    print(f"\n{Color.GREEN}Starting Student Hub Advanced Diagnostic Scanner...{Color.RESET}")
    e1 = check_python_syntax()
    e2 = check_html_includes()
    e3 = check_js_html_bindings()
    e4 = check_local_storage_volatility()
    e5 = check_dependencies()

    total = e1 + e2 + e3 + e4 + e5
    print_header("DIAGNOSTIC COMPLETE")
    if total == 0:
        print(f"{Color.GREEN}✓ System is pristine! Data storage is permanent and all links are active.{Color.RESET}\n")
    else:
        print(f"{Color.RED}⚠ Found {total} issue(s). Please review the warnings above to prevent bugs.{Color.RESET}\n")


if __name__ == "__main__":
    run_diagnostics()