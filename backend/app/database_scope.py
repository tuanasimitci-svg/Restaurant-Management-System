"""Explicit, closed database profiles; local recovery configuration stays default."""
from ipaddress import ip_address, ip_network


def validate_database_scope(config):
    profile = config.get('DB_PROFILE', 'local')
    if profile == 'local' and config['DB_NAME'] == 'restaurant_management_db':
        return
    if profile != 'tailscale-shared' or config['DB_NAME'] != 'turquoise_shared_db':
        raise ValueError('Database name/profile mismatch')
    host, port = config['DB_HOST'], int(config['DB_PORT'])
    if host == '127.0.0.1' and port == 3316:
        return
    try:
        address = ip_address(host)
    except ValueError:
        raise ValueError('Use the verified Tailscale IPv4 address') from None
    if address not in ip_network('100.64.0.0/10') or port != 13316:
        raise ValueError('Shared profile requires Tailscale IPv4:13316 or local 127.0.0.1:3316')
